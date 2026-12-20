import { Events, MessageFlags, PermissionFlagsBits, SlashCommandBuilder, type GuildMember } from 'discord.js';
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
    .setDescription('Gestiona la automoderación, whitelist y palabras prohibidas')
    .addSubcommand((sub) => sub.setName('status').setDescription('Muestra la configuración activa de automod'))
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
    .addSubcommandGroup((group) =>
      group
        .setName('badword')
        .setDescription('Palabras prohibidas bloqueadas por automod')
        .addSubcommand((sub) =>
          sub
            .setName('add')
            .setDescription('Añade una palabra prohibida')
            .addStringOption((o) => o.setName('palabra').setDescription('Palabra a bloquear').setRequired(true))
        )
        .addSubcommand((sub) =>
          sub
            .setName('remove')
            .setDescription('Elimina una palabra prohibida')
            .addStringOption((o) => o.setName('palabra').setDescription('Palabra a quitar').setRequired(true))
        )
        .addSubcommand((sub) => sub.setName('list').setDescription('Lista las palabras prohibidas'))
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
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({
        content: 'Solo administradores pueden gestionar automod.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (!group && sub === 'status') {
      const [enabled, cfg, whitelist] = await Promise.all([
        ctx.modules.isEnabled(guildId, 'automod'),
        ctx.modules.getConfig<AutomodConfig>(guildId, 'automod'),
        ctx.guildRepo.listWhitelistDomains(guildId)
      ]);
      const embed = createNoriEmbed('Automod • Estado')
        .setTitle('Configuración activa de Automod')
        .addFields(
          { name: 'Estado', value: enabled ? '🟢 Activo' : '🔴 Desactivado', inline: true },
          { name: 'Invitaciones', value: cfg.blockInvites ? 'Bloqueadas' : 'Permitidas', inline: true },
          { name: 'Enlaces externos', value: cfg.blockLinks ? 'Bloqueados' : 'Permitidos', inline: true },
          { name: 'Máx. menciones', value: String(cfg.maxMentions), inline: true },
          { name: 'Spam máx. msgs', value: `${cfg.spamMaxMessages} / ${Math.round(cfg.spamWindowMs / 1000)}s`, inline: true },
          { name: 'Cuenta comprometida', value: cfg.compromisedAction, inline: true },
          { name: 'Whitelist', value: whitelist.length ? whitelist.map((d) => `\`${d}\``).join(', ') : 'Vacía' },
          { name: 'Palabras prohibidas', value: `${(cfg.bannedWords ?? []).length} registradas` }
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    if (group === 'badword') {
      const cfg = await ctx.modules.getConfig<AutomodConfig>(guildId, 'automod');
      const list = Array.isArray(cfg.bannedWords) ? [...cfg.bannedWords] : [];

      if (sub === 'list') {
        const embed = createNoriEmbed('Automod • Palabras prohibidas')
          .setTitle('Palabras bloqueadas')
          .setDescription(list.length ? list.map((w) => `• \`${w}\``).join('\n') : 'No hay palabras prohibidas.');
        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        return true;
      }

      const word = interaction.options.getString('palabra', true).trim().toLowerCase();
      if (sub === 'add') {
        const next = Array.from(new Set([...list, word]));
        await ctx.modules.updateConfig(guildId, 'automod', { bannedWords: next });
        await interaction.reply({ content: `Palabra \`${word}\` añadida al filtro.`, flags: MessageFlags.Ephemeral });
        return true;
      }
      if (sub === 'remove') {
        const next = list.filter((w) => w.toLowerCase() !== word);
        await ctx.modules.updateConfig(guildId, 'automod', { bannedWords: next });
        await interaction.reply({ content: `Palabra \`${word}\` eliminada del filtro.`, flags: MessageFlags.Ephemeral });
        return true;
      }
    }

    if (group === 'whitelist') {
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
    }

    return true;
  }
};
