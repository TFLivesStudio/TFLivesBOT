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
  DEFAULT_BOOST_CARD_CONFIG,
  interpolateCardText,
  mergeCardConfig,
  renderCustomCardPng,
  type ImageCardConfig
} from '../../core/cardRenderer';
import type { BotContext } from '../../core/context';
import { isGuildAdmin } from '../../core/context';
import { logger } from '../../core/logger';
import type { BotModule } from '../../core/module';

export async function sendBoostCard(
  ctx: BotContext,
  member: GuildMember,
  channelIdOverride?: string | null
): Promise<{ ok: boolean; error?: string; channelId?: string }> {
  const settings = await ctx.guildRepo.getSettings(member.guild.id);
  const channelId = channelIdOverride || settings.boostChannelId;
  if (!channelId) {
    return { ok: false, error: 'No hay canal de Server Boost configurado en el Dashboard.' };
  }

  const channel = (await ctx.client.channels.fetch(channelId).catch(() => null)) as TextChannel | null;
  if (!channel || !('send' in channel)) {
    return { ok: false, error: 'No encontré el canal de Boost o Nori no tiene permisos.' };
  }

  const cfg = mergeCardConfig(
    DEFAULT_BOOST_CARD_CONFIG,
    settings.boostCardConfig as Partial<ImageCardConfig> | null
  );

  const vars = {
    user: `<@${member.id}>`,
    username: member.user.username,
    displayName: member.displayName || member.user.username,
    server: member.guild.name,
    memberCount: member.guild.memberCount,
    boostCount: member.guild.premiumSubscriptionCount ?? 1,
    boostTier: member.guild.premiumTier ?? 0,
    avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 })
  };

  const buffer = await renderCustomCardPng(cfg, vars);
  const content = interpolateCardText(
    settings.boostMessageText ||
      '¡Muchas gracias {user} por boostear **{server}**! Ahora sumamos **{boostCount} boosts** (Nivel {boostTier}). 💙🚀',
    vars
  );

  await channel.send({
    content,
    files: [new AttachmentBuilder(buffer, { name: `boost-${member.id}.png` })]
  });

  return { ok: true, channelId: channel.id };
}

const commands = [
  new SlashCommandBuilder()
    .setName('boost-test')
    .setDescription('Envía una vista previa de la tarjeta de agradecimiento por Server Boost')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON()
];

export const boostModule: BotModule = {
  key: 'boost',
  name: 'Agradecimiento por Boost (Imagen Custom)',
  description: 'Envía una tarjeta PNG personalizada con su propio fondo, fuente y posiciones cada vez que alguien boostea el servidor.',
  defaultEnabled: true,
  defaultConfig: {},
  commands,
  register(ctx) {
    ctx.client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
      const startedBoosting = !oldMember.premiumSince && Boolean(newMember.premiumSince);
      if (!startedBoosting) return;

      const guildId = newMember.guild.id;
      if (!(await ctx.modules.isEnabled(guildId, 'boost'))) return;

      try {
        await sendBoostCard(ctx, newMember);
      } catch (err) {
        logger.warn('boost', `Error enviando tarjeta de boost para ${newMember.id}`, err);
      }
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'boost-test' || !interaction.guild) return false;
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({
        content: 'Solo administradores pueden probar la tarjeta de boost.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const res = await sendBoostCard(ctx, member, interaction.channelId);
    if (!res.ok) {
      await interaction.editReply(`No pude enviar la vista previa: ${res.error}`);
      return true;
    }
    await interaction.editReply(`¡Tarjeta de boost enviada en <#${res.channelId}>! 🚀💙`);
    return true;
  }
};
