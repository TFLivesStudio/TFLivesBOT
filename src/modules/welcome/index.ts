import {
  AttachmentBuilder,
  Events,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember,
  type TextChannel
} from 'discord.js';
import {
  DEFAULT_WELCOME_CARD_CONFIG,
  interpolateCardText,
  mergeCardConfig,
  renderCustomCardPng,
  type ImageCardConfig
} from '../../core/cardRenderer';
import type { BotContext } from '../../core/context';
import { isGuildAdmin } from '../../core/context';
import { logger } from '../../core/logger';
import type { BotModule } from '../../core/module';

export async function sendWelcomeCard(
  ctx: BotContext,
  member: GuildMember,
  channelIdOverride?: string | null
): Promise<{ ok: boolean; error?: string; channelId?: string }> {
  const settings = await ctx.guildRepo.getSettings(member.guild.id);
  const channelId = channelIdOverride || settings.welcomeChannelId;
  if (!channelId) {
    return { ok: false, error: 'No hay canal de bienvenidas configurado en el Dashboard.' };
  }

  const channel = (await ctx.client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
  if (!channel || !('send' in channel)) {
    return { ok: false, error: 'No encontré el canal de bienvenidas o Nori no tiene permisos.' };
  }

  const cfg = mergeCardConfig(
    DEFAULT_WELCOME_CARD_CONFIG,
    settings.welcomeCardConfig as Partial<ImageCardConfig> | null
  );

  const vars = {
    user: `<@${member.id}>`,
    username: member.user.username,
    displayName: member.displayName || member.user.username,
    server: member.guild.name,
    memberCount: member.guild.memberCount,
    boostCount: member.guild.premiumSubscriptionCount ?? 0,
    boostTier: member.guild.premiumTier ?? 0,
    avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 })
  };

  const buffer = await renderCustomCardPng(cfg, vars);
  const content = interpolateCardText(
    settings.welcomeMessageText ||
      '¡Bienvenido/a {user} a **{server}**! Ahora somos **{memberCount}** miembros. 💙',
    vars
  );

  await channel.send({
    content,
    files: [new AttachmentBuilder(buffer, { name: `bienvenida-${member.id}.png` })]
  });

  return { ok: true, channelId: channel.id };
}

const commands = [
  new SlashCommandBuilder()
    .setName('welcome-test')
    .setDescription('Envía una vista previa de la tarjeta de bienvenida personalizada')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON()
];

/**
 * Módulo de Bienvenidas con imagen personalizada: SIEMPRE ACTIVO.
 */
export const welcomeModule: BotModule = {
  key: 'welcome',
  name: 'Bienvenidas con Imagen Custom',
  description: 'Siempre activo. Genera una tarjeta PNG personalizada por usuario con fondo, fuente y posiciones editables desde el Dashboard.',
  defaultEnabled: true,
  alwaysActive: true,
  defaultConfig: {},
  commands,
  register(ctx) {
    ctx.client.on(Events.GuildMemberAdd, async (member) => {
      try {
        const res = await sendWelcomeCard(ctx, member);
        if (!res.ok && res.error) {
          logger.debug('welcome', res.error);
        }
      } catch (err) {
        logger.warn('welcome', `Error enviando tarjeta de bienvenida para ${member.id}`, err);
      }
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'welcome-test' || !interaction.guild) return false;
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({
        content: 'Solo administradores pueden probar la tarjeta de bienvenida.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const res = await sendWelcomeCard(ctx, member, interaction.channelId);
    if (!res.ok) {
      await interaction.editReply(`No pude enviar la vista previa: ${res.error}`);
      return true;
    }
    await interaction.editReply(`¡Tarjeta de bienvenida enviada en <#${res.channelId}>! 💙`);
    return true;
  }
};
