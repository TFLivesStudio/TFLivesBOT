import {
  and,
  desc,
  eq,
  gte,
  sql
} from 'drizzle-orm';
import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type GuildMember,
  type TextChannel
} from 'discord.js';
import type { BotContext } from '../../core/context';
import { isGuildAdmin } from '../../core/context';
import { formatDuration, parseDurationMs } from '../../core/duration';
import { createNoriEmbed } from '../../core/embed';
import { detectLanguage } from '../../core/language';
import type { BotModule } from '../../core/module';
import { moderationCases } from '../../db/schema';
import {
  DEFAULT_ESCALATION_RULES,
  evaluateWarnEscalation,
  validateSevereSanction,
  type EscalationRule,
  type ModerationAction
} from './logic';

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

export async function recordModerationCase(
  ctx: BotContext,
  data: {
    guildId: string;
    targetUserId: string;
    moderatorId: string;
    action: ModerationAction;
    reason: string;
    compromisedAccount?: boolean;
    durationMs?: number | null;
  }
): Promise<number> {
  const [maxRow] = await ctx.db
    .select({ maxCase: sql<number>`COALESCE(MAX(${moderationCases.caseNumber}), 0)` })
    .from(moderationCases)
    .where(eq(moderationCases.guildId, data.guildId));
  const caseNumber = Number(maxRow?.maxCase ?? 0) + 1;

  await ctx.db.insert(moderationCases).values({
    guildId: data.guildId,
    caseNumber,
    targetUserId: data.targetUserId,
    moderatorId: data.moderatorId,
    action: data.action,
    reason: data.reason,
    compromisedAccount: data.compromisedAccount ?? false,
    durationMs: data.durationMs ?? null,
    active: true
  });

  return caseNumber;
}

export async function countRecentWarns(
  ctx: BotContext,
  guildId: string,
  userId: string,
  windowDays: number
): Promise<number> {
  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const rows = await ctx.db
    .select({ count: sql<number>`COUNT(*)` })
    .from(moderationCases)
    .where(
      and(
        eq(moderationCases.guildId, guildId),
        eq(moderationCases.targetUserId, userId),
        eq(moderationCases.active, true),
        gte(moderationCases.createdAt, since),
        sql`${moderationCases.action} IN ('warn', 'automod')`
      )
    );
  return Number(rows[0]?.count ?? 0);
}

export async function applyWarnWithEscalation(
  ctx: BotContext,
  opts: {
    guildId: string;
    target: GuildMember;
    moderatorId: string;
    reason: string;
    action?: 'warn' | 'automod';
  }
): Promise<{ caseNumber: number; warnCount: number; escalation: EscalationRule | null }> {
  const cfg = await ctx.modules.getConfig<{
    warnWindowDays: number;
    escalationRules: EscalationRule[];
  }>(opts.guildId, 'moderation');

  const caseNumber = await recordModerationCase(ctx, {
    guildId: opts.guildId,
    targetUserId: opts.target.id,
    moderatorId: opts.moderatorId,
    action: opts.action ?? 'warn',
    reason: opts.reason
  });

  const warnCount = await countRecentWarns(ctx, opts.guildId, opts.target.id, cfg.warnWindowDays || 7);
  const escalation = evaluateWarnEscalation(warnCount, cfg.escalationRules ?? DEFAULT_ESCALATION_RULES);

  if (escalation && opts.target.moderatable) {
    const durationMs = Math.min(escalation.timeoutMs, MAX_TIMEOUT_MS);
    await opts.target
      .timeout(durationMs, `Escalado automático tras ${warnCount} advertencias`)
      .catch(() => undefined);

    const escCase = await recordModerationCase(ctx, {
      guildId: opts.guildId,
      targetUserId: opts.target.id,
      moderatorId: ctx.client.user?.id ?? 'nori',
      action: 'timeout',
      reason: `Escalado automático (${warnCount} warns en ${cfg.warnWindowDays || 7} días)`,
      durationMs
    });

    const escEmbed = createNoriEmbed('Moderación • Escalado automático')
      .setTitle(`Caso #${escCase} — Timeout automático`)
      .addFields(
        { name: 'Usuario', value: `${opts.target.user.tag} (<@${opts.target.id}>)`, inline: true },
        { name: 'Duración', value: formatDuration(durationMs, 'es'), inline: true },
        { name: 'Motivo', value: `Alcanzó ${warnCount} advertencias activas.` }
      );
    await ctx.logs.logGeneral(opts.guildId, escEmbed);
  }

  return { caseNumber, warnCount, escalation };
}

async function canModerate(interaction: ChatInputCommandInteraction, ctx: BotContext): Promise<boolean> {
  const member = interaction.member as GuildMember | null;
  if (!member) return false;
  if (await isGuildAdmin(member, ctx)) return true;
  return member.permissions.has(PermissionFlagsBits.ModerateMembers);
}

const commands = [
  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Aplica una advertencia a un usuario (razón obligatoria)')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario a advertir').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Consulta el historial de advertencias de un usuario')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario a consultar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Silencia temporalmente a un usuario (razón obligatoria)')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario a silenciar').setRequired(true))
    .addStringOption((o) => o.setName('duracion').setDescription('Ej: 10m, 1h, 1d').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Elimina entre 1 y 100 mensajes del canal (razón obligatoria)')
    .addIntegerOption((o) =>
      o.setName('cantidad').setDescription('Número de mensajes (1-100)').setMinValue(1).setMaxValue(100).setRequired(true)
    )
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .addUserOption((o) => o.setName('usuario').setDescription('Filtrar solo mensajes de este usuario').setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsa SOLO a una cuenta comprometida (regla estricta)')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario comprometido').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .addBooleanOption((o) =>
      o
        .setName('cuenta_comprometida')
        .setDescription('Confirma si se trata de una cuenta comprometida/hackeada')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banea SOLO a una cuenta comprometida (regla estricta)')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario comprometido').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .addBooleanOption((o) =>
      o
        .setName('cuenta_comprometida')
        .setDescription('Confirma si se trata de una cuenta comprometida/hackeada')
        .setRequired(true)
    )
    .addIntegerOption((o) =>
      o.setName('borrar_horas').setDescription('Horas de mensajes a borrar (0-168)').setMinValue(0).setMaxValue(168)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('softban')
    .setDescription('Softban (ban + unban para limpiar spam) SOLO para cuentas comprometidas')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario comprometido').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .addBooleanOption((o) =>
      o
        .setName('cuenta_comprometida')
        .setDescription('Confirma si se trata de una cuenta comprometida/hackeada')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Desactiva todas las advertencias activas de un usuario (razón obligatoria)')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Motivo obligatorio').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('case')
    .setDescription('Muestra los detalles de un caso de moderación por su número')
    .addIntegerOption((o) => o.setName('numero').setDescription('Número de caso').setMinValue(1).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .toJSON()
];

export const moderationModule: BotModule = {
  key: 'moderation',
  name: 'Moderación',
  description: 'Warn, timeout, purge, clearwarns y case con razón obligatoria y escalado automático. Kick/ban/softban restringidos exclusivamente a cuentas comprometidas.',
  defaultEnabled: true,
  defaultConfig: {
    warnWindowDays: 7,
    escalationRules: DEFAULT_ESCALATION_RULES
  },
  commands,
  register() {
    // Los comandos se despachan vía handleCommand
  },
  async handleCommand(interaction, ctx) {
    const cmd = interaction.commandName;
    if (!['warn', 'warnings', 'timeout', 'purge', 'kick', 'ban', 'softban', 'clearwarns', 'case'].includes(cmd)) {
      return false;
    }
    if (!interaction.guild) return true;
    const guildId = interaction.guild.id;

    if (!(await ctx.modules.isEnabled(guildId, 'moderation'))) {
      await interaction.reply({
        content: 'El módulo de moderación está desactivado actualmente.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (!(await canModerate(interaction, ctx))) {
      await interaction.reply({
        content: 'No tienes permisos suficientes para usar este comando.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (cmd === 'warnings') {
      const target = interaction.options.getUser('usuario', true);
      const rows = await ctx.db
        .select()
        .from(moderationCases)
        .where(
          and(
            eq(moderationCases.guildId, guildId),
            eq(moderationCases.targetUserId, target.id)
          )
        )
        .orderBy(desc(moderationCases.createdAt))
        .limit(10);

      const embed = createNoriEmbed('Moderación • Historial')
        .setTitle(`Historial de ${target.tag}`)
        .setDescription(
          rows.length === 0
            ? 'Este usuario no tiene sanciones registradas.'
            : rows
                .map(
                  (r) =>
                    `**#${r.caseNumber}** \`${r.action}\` — ${r.reason} (<t:${Math.floor(
                      r.createdAt.getTime() / 1000
                    )}:R>)`
                )
                .join('\n')
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    if (cmd === 'clearwarns') {
      const target = interaction.options.getUser('usuario', true);
      const reason = interaction.options.getString('razon', true).trim();
      const cleared = await ctx.db
        .update(moderationCases)
        .set({ active: false })
        .where(
          and(
            eq(moderationCases.guildId, guildId),
            eq(moderationCases.targetUserId, target.id),
            eq(moderationCases.active, true),
            sql`${moderationCases.action} IN ('warn', 'automod')`
          )
        )
        .returning({ id: moderationCases.id });

      const embed = createNoriEmbed('Moderación • Clearwarns')
        .setTitle('Advertencias limpiadas')
        .addFields(
          { name: 'Usuario', value: `${target.tag} (<@${target.id}>)`, inline: true },
          { name: 'Moderador', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Warns desactivados', value: String(cleared.length), inline: true },
          { name: 'Motivo', value: reason }
        );
      await ctx.logs.logGeneral(guildId, embed);
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    if (cmd === 'case') {
      const num = interaction.options.getInteger('numero', true);
      const [row] = await ctx.db
        .select()
        .from(moderationCases)
        .where(and(eq(moderationCases.guildId, guildId), eq(moderationCases.caseNumber, num)))
        .limit(1);
      if (!row) {
        await interaction.reply({
          content: `No existe ningún caso con el número **#${num}**.`,
          flags: MessageFlags.Ephemeral
        });
        return true;
      }
      const embed = createNoriEmbed(`Moderación • Caso #${row.caseNumber}`)
        .setTitle(`Caso #${row.caseNumber} — ${row.action.toUpperCase()}`)
        .addFields(
          { name: 'Usuario objetivo', value: `<@${row.targetUserId}> (\`${row.targetUserId}\`)`, inline: true },
          { name: 'Moderador', value: `<@${row.moderatorId}>`, inline: true },
          { name: 'Estado', value: row.active ? 'Activo' : 'Inactivo / limpiado', inline: true },
          { name: 'Cuenta comprometida', value: row.compromisedAccount ? 'Sí' : 'No', inline: true },
          { name: 'Fecha', value: `<t:${Math.floor(row.createdAt.getTime() / 1000)}:F>`, inline: true },
          { name: 'Motivo', value: row.reason }
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    if (cmd === 'warn') {
      const targetUser = interaction.options.getUser('usuario', true);
      const reason = interaction.options.getString('razon', true).trim();
      const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!targetMember) {
        await interaction.reply({ content: 'No encontré a ese usuario en el servidor.', flags: MessageFlags.Ephemeral });
        return true;
      }

      const { caseNumber, warnCount, escalation } = await applyWarnWithEscalation(ctx, {
        guildId,
        target: targetMember,
        moderatorId: interaction.user.id,
        reason,
        action: 'warn'
      });

      const embed = createNoriEmbed('Moderación • Warn')
        .setTitle(`Caso #${caseNumber} — Advertencia aplicada`)
        .addFields(
          { name: 'Usuario', value: `${targetUser.tag} (<@${targetUser.id}>)`, inline: true },
          { name: 'Moderador', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Warns activos', value: `${warnCount}`, inline: true },
          { name: 'Motivo', value: reason }
        );
      if (escalation) {
        embed.addFields({
          name: 'Escalado automático',
          value: `Se aplicó un timeout de **${formatDuration(escalation.timeoutMs, 'es')}**.`
        });
      }

      await ctx.logs.logGeneral(guildId, embed);
      await interaction.reply({ embeds: [embed] });
      return true;
    }

    if (cmd === 'timeout') {
      const targetUser = interaction.options.getUser('usuario', true);
      const durationRaw = interaction.options.getString('duracion', true);
      const reason = interaction.options.getString('razon', true).trim();
      const durationMs = parseDurationMs(durationRaw);
      if (!durationMs || durationMs > MAX_TIMEOUT_MS) {
        await interaction.reply({
          content: 'Duración inválida. Usa formatos como `10m`, `1h`, `1d` (máximo 28 días).',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
      if (!targetMember || !targetMember.moderatable) {
        await interaction.reply({
          content: 'No puedo aplicar timeout a ese usuario (verifica jerarquía de roles).',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      await targetMember.timeout(durationMs, `${reason} (por ${interaction.user.tag})`);
      const caseNumber = await recordModerationCase(ctx, {
        guildId,
        targetUserId: targetUser.id,
        moderatorId: interaction.user.id,
        action: 'timeout',
        reason,
        durationMs
      });

      const embed = createNoriEmbed('Moderación • Timeout')
        .setTitle(`Caso #${caseNumber} — Timeout aplicado`)
        .addFields(
          { name: 'Usuario', value: `${targetUser.tag} (<@${targetUser.id}>)`, inline: true },
          { name: 'Moderador', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Duración', value: formatDuration(durationMs, 'es'), inline: true },
          { name: 'Motivo', value: reason }
        );
      await ctx.logs.logGeneral(guildId, embed);
      await interaction.reply({ embeds: [embed] });
      return true;
    }

    if (cmd === 'purge') {
      const amount = interaction.options.getInteger('cantidad', true);
      const reason = interaction.options.getString('razon', true).trim();
      const filterUser = interaction.options.getUser('usuario', false);
      const channel = interaction.channel as TextChannel | null;
      if (!channel || !('bulkDelete' in channel)) {
        await interaction.reply({
          content: 'Este comando solo funciona en canales de texto del servidor.',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }

      let deletedCount = 0;
      if (filterUser) {
        const fetched = await channel.messages.fetch({ limit: 100 });
        const toDelete = fetched
          .filter((m) => m.author.id === filterUser.id)
          .first(amount);
        const deleted = await channel.bulkDelete(toDelete, true);
        deletedCount = deleted.size;
      } else {
        const deleted = await channel.bulkDelete(amount, true);
        deletedCount = deleted.size;
      }

      const caseNumber = await recordModerationCase(ctx, {
        guildId,
        targetUserId: filterUser?.id ?? 'channel:' + channel.id,
        moderatorId: interaction.user.id,
        action: 'purge',
        reason
      });

      const embed = createNoriEmbed('Moderación • Purge')
        .setTitle(`Caso #${caseNumber} — Mensajes eliminados`)
        .addFields(
          { name: 'Canal', value: `<#${channel.id}>`, inline: true },
          { name: 'Cantidad', value: `${deletedCount}`, inline: true },
          { name: 'Moderador', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Motivo', value: reason }
        );
      await ctx.logs.logGeneral(guildId, embed);
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    // Sanciones graves: kick, ban, softban — SOLO cuentas comprometidas
    const action = cmd as 'kick' | 'ban' | 'softban';
    const targetUser = interaction.options.getUser('usuario', true);
    const reason = interaction.options.getString('razon', true).trim();
    const compromisedAccount = interaction.options.getBoolean('cuenta_comprometida', true);
    const lang = detectLanguage(reason, ctx.env.DEFAULT_LANGUAGE);

    const validation = validateSevereSanction(action, { compromisedAccount, reason });
    if (!validation.allowed) {
      await interaction.reply({
        content: lang === 'en' ? validation.errorEn : validation.errorEs,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
    if (action === 'kick') {
      if (!targetMember || !targetMember.kickable) {
        await interaction.reply({
          content: 'No puedo expulsar a ese usuario (verifica jerarquía de roles).',
          flags: MessageFlags.Ephemeral
        });
        return true;
      }
      await targetMember.kick(`[Cuenta comprometida] ${reason}`);
    } else if (action === 'ban') {
      const hours = interaction.options.getInteger('borrar_horas', false) ?? 24;
      await interaction.guild.members.ban(targetUser.id, {
        reason: `[Cuenta comprometida] ${reason}`,
        deleteMessageSeconds: hours * 3600
      });
    } else if (action === 'softban') {
      await interaction.guild.members.ban(targetUser.id, {
        reason: `[Softban - Cuenta comprometida] ${reason}`,
        deleteMessageSeconds: 24 * 3600
      });
      await interaction.guild.members.unban(targetUser.id, '[Softban completado]').catch(() => undefined);
    }

    const caseNumber = await recordModerationCase(ctx, {
      guildId,
      targetUserId: targetUser.id,
      moderatorId: interaction.user.id,
      action,
      reason,
      compromisedAccount: true
    });

    const embed = createNoriEmbed(`Moderación • ${action.toUpperCase()}`)
      .setTitle(`Caso #${caseNumber} — ${action.toUpperCase()} (Cuenta comprometida)`)
      .addFields(
        { name: 'Usuario', value: `${targetUser.tag} (<@${targetUser.id}>)`, inline: true },
        { name: 'Moderador', value: `<@${interaction.user.id}>`, inline: true },
        { name: 'Cuenta comprometida', value: 'Sí (confirmado)', inline: true },
        { name: 'Motivo', value: reason }
      );
    await ctx.logs.logGeneral(guildId, embed);
    await interaction.reply({ embeds: [embed] });
    return true;
  }
};
