import { Events, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { isGuildAdmin } from '../../core/context';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { applyWarnWithEscalation, recordModerationCase } from '../moderation';
import {
  DEFAULT_AUTOMOD_CONFIG,
  evaluateAutomod,
  normalizeDomain,
  SpamTracker,
  type AutomodConfig
} from './engine';

const tracker = new SpamTracker(500);

const commands = [
  new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Gestiona la whitelist de dominios permitidos en automoderación')
    .addSubcommandGroup((group) =>
      group
        .setName('whitelist')
        .setDescription('Dominios permitidos por automod')
        .addSubcommand((sub) =>
          sub
            .setName('add')
            .setDescription('Añade un dominio seguro (ej. modrinth.com)')
            .addStringOption((o) => o.setName('dominio').setDescription('Dominio a permitir').setRequired(true))
        )
        .addSubcommand((sub) =>
          sub
            .setName('remove')
            .setDescription('Elimina un dominio de la whitelist')
            .addStringOption((o) => o.setName('dominio').setDescription('Dominio a eliminar').setRequired(true))
        )
        .addSubcommand((sub) => sub.setName('list').setDescription('Lista los dominios permitidos'))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON()
];

export const automodModule: BotModule = {
  key: 'automod',
  name: 'Automoderación',
  description: 'Bloquea invitaciones, enlaces no autorizados (con whitelist ej. modrinth.com), spam, menciones masivas y palabras prohibidas.',
  defaultEnabled: true,
  defaultConfig: DEFAULT_AUTOMOD_CONFIG as unknown as Record<string, unknown>,
  commands,
  register(ctx) {
    ctx.client.on(Events.MessageCreate, async (message) => {
      if (!message.guild || message.author.bot || !message.member) return;
      const guildId = message.guild.id;
      if (!(await ctx.modules.isEnabled(guildId, 'automod'))) return;
      if (await isGuildAdmin(message.member, ctx)) return;

      const config = await ctx.modules.getConfig<AutomodConfig>(guildId, 'automod');
      const whitelist = await ctx.guildRepo.listWhitelistDomains(guildId);
      const mentionCount =
        message.mentions.users.size +
        message.mentions.roles.size +
        (message.mentions.everyone ? 5 : 0);

      const result = evaluateAutomod(
        {
          guildId,
          userId: message.author.id,
          channelId: message.channelId,
          content: message.content,
          mentionCount
        },
        config,
        whitelist,
        tracker
      );

      if (!result.violated) return;

      await message.delete().catch(() => undefined);
      const summary = result.violations.map((v) => `• ${v.detail}`).join('\n');

      const logEmbed = createNoriEmbed('Automod • Acción automática')
        .setTitle(
          result.suspectedCompromised
            ? 'Alerta de posible cuenta comprometida'
            : 'Mensaje bloqueado por Automod'
        )
        .addFields(
          { name: 'Usuario', value: `${message.author.tag} (<@${message.author.id}>)`, inline: true },
          { name: 'Canal', value: `<#${message.channelId}>`, inline: true },
          { name: 'Motivos', value: summary }
        );

      if (result.suspectedCompromised && config.compromisedAction !== 'none') {
        if (config.compromisedAction === 'softban' && message.member.bannable) {
          await message.guild.members.ban(message.author.id, {
            reason: '[Automod] Posible cuenta comprometida enviando spam multi-canal',
            deleteMessageSeconds: 24 * 3600
          });
          await message.guild.members.unban(message.author.id, '[Softban completado]').catch(() => undefined);
          await recordModerationCase(ctx, {
            guildId,
            targetUserId: message.author.id,
            moderatorId: ctx.client.user?.id ?? 'nori',
            action: 'softban',
            reason: 'Posible cuenta comprometida detectada por automod',
            compromisedAccount: true
          });
          logEmbed.addFields({ name: 'Acción aplicada', value: 'Softban automático (limpieza 24h).' });
        } else if (message.member.moderatable) {
          await message.member.timeout(6 * 60 * 60 * 1000, '[Automod] Posible cuenta comprometida').catch(() => undefined);
          await recordModerationCase(ctx, {
            guildId,
            targetUserId: message.author.id,
            moderatorId: ctx.client.user?.id ?? 'nori',
            action: 'timeout',
            reason: 'Posible cuenta comprometida detectada por automod',
            durationMs: 6 * 60 * 60 * 1000,
            compromisedAccount: true
          });
          logEmbed.addFields({ name: 'Acción aplicada', value: 'Timeout preventivo de 6h.' });
        }
      } else {
        await applyWarnWithEscalation(ctx, {
          guildId,
          target: message.member,
          moderatorId: ctx.client.user?.id ?? 'nori',
          reason: result.violations[0]?.detail ?? 'Violación de automod',
          action: 'automod'
        });
      }

      await ctx.logs.logGeneral(guildId, logEmbed);

      if ('send' in message.channel) {
        const notice = await message.channel
          .send({
            content: `<@${message.author.id}>, tu mensaje fue eliminado por automoderación: **${result.violations[0]?.detail ?? 'Regla incumplida'}**.`
          })
          .catch(() => null);
        if (notice) {
          setTimeout(() => notice.delete().catch(() => undefined), 6000);
        }
      }
    });
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'automod' || !interaction.guild) return false;
    const member = interaction.member as import('discord.js').GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({
        content: 'Solo administradores pueden gestionar la whitelist de automod.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'list') {
      const domains = await ctx.guildRepo.listWhitelistDomains(guildId);
      const embed = createNoriEmbed('Automod • Whitelist')
        .setTitle('Dominios permitidos')
        .setDescription(
          domains.length === 0
            ? 'No hay dominios en la whitelist.'
            : domains.map((d) => `• \`${d}\``).join('\n')
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    const rawDomain = interaction.options.getString('dominio', true);
    const domain = normalizeDomain(rawDomain);
    if (!domain || !domain.includes('.')) {
      await interaction.reply({
        content: 'Introduce un dominio válido (por ejemplo: `modrinth.com`).',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (sub === 'add') {
      await ctx.guildRepo.addWhitelistDomain(guildId, domain, interaction.user.id);
      await interaction.reply({
        content: `Dominio \`${domain}\` añadido a la whitelist de automod.`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (sub === 'remove') {
      const removed = await ctx.guildRepo.removeWhitelistDomain(guildId, domain);
      await interaction.reply({
        content: removed
          ? `Dominio \`${domain}\` eliminado de la whitelist.`
          : `El dominio \`${domain}\` no estaba en la whitelist.`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    return true;
  }
};
