import { and, eq, lte } from 'drizzle-orm';
import {
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildMember
} from 'discord.js';
import { isGuildAdmin } from '../../core/context';
import { formatDuration, parseDurationMs } from '../../core/duration';
import { createNoriEmbed } from '../../core/embed';
import { logger } from '../../core/logger';
import type { BotModule } from '../../core/module';
import { tempRoles } from '../../db/schema';

let expiryTimer: NodeJS.Timeout | null = null;

const commands = [
  new SlashCommandBuilder()
    .setName('temprole')
    .setDescription('Asigna y gestiona roles temporales (desactivado por defecto)')
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Asigna un rol temporal a un usuario')
        .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
        .addRoleOption((o) => o.setName('rol').setDescription('Rol temporal').setRequired(true))
        .addStringOption((o) => o.setName('duracion').setDescription('Ej: 30m, 2h, 7d').setRequired(true))
        .addStringOption((o) => o.setName('razon').setDescription('Motivo').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Retira un rol temporal antes de su vencimiento')
        .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
        .addRoleOption((o) => o.setName('rol').setDescription('Rol').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Lista los roles temporales activos')
        .addUserOption((o) => o.setName('usuario').setDescription('Filtrar por usuario').setRequired(false))
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .toJSON()
];

export const tempRolesModule: BotModule = {
  key: 'tempRoles',
  name: 'Roles Temporales',
  description: 'Asigna roles con expiración automática y limpieza programada. Desactivado por defecto.',
  defaultEnabled: false,
  defaultConfig: {
    checkIntervalSeconds: 60
  },
  commands,
  register(ctx) {
    if (expiryTimer) clearInterval(expiryTimer);
    expiryTimer = setInterval(async () => {
      try {
        const now = new Date();
        const expired = await ctx.db
          .select()
          .from(tempRoles)
          .where(lte(tempRoles.expiresAt, now));

        for (const row of expired) {
          const guild = ctx.client.guilds.cache.get(row.guildId);
          if (guild && (await ctx.modules.isEnabled(row.guildId, 'tempRoles'))) {
            const member = await guild.members.fetch(row.userId).catch(() => null);
            if (member && member.roles.cache.has(row.roleId)) {
              await member.roles.remove(row.roleId, 'Rol temporal expirado').catch(() => undefined);
            }
            const embed = createNoriEmbed('Roles Temporales • Expirado')
              .setTitle('Rol temporal retirado automáticamente')
              .addFields(
                { name: 'Usuario', value: `<@${row.userId}>`, inline: true },
                { name: 'Rol', value: `<@&${row.roleId}>`, inline: true },
                { name: 'Motivo original', value: row.reason }
              );
            await ctx.logs.logGeneral(row.guildId, embed);
          }
          await ctx.db.delete(tempRoles).where(eq(tempRoles.id, row.id));
        }
      } catch (err) {
        logger.warn('tempRoles', 'Error procesando expiración de roles temporales', err);
      }
    }, 60_000);
  },
  shutdown() {
    if (expiryTimer) {
      clearInterval(expiryTimer);
      expiryTimer = null;
    }
  },
  async handleCommand(interaction, ctx) {
    if (interaction.commandName !== 'temprole' || !interaction.guild) return false;
    const guildId = interaction.guild.id;
    const member = interaction.member as GuildMember | null;
    if (!member || !(await isGuildAdmin(member, ctx))) {
      await interaction.reply({ content: 'Solo administradores pueden gestionar roles temporales.', flags: MessageFlags.Ephemeral });
      return true;
    }
    if (!(await ctx.modules.isEnabled(guildId, 'tempRoles'))) {
      await interaction.reply({
        content: 'El módulo de roles temporales está desactivado. Actívalo desde el Dashboard.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const sub = interaction.options.getSubcommand();

    if (sub === 'list') {
      const user = interaction.options.getUser('usuario');
      const cond = user
        ? and(eq(tempRoles.guildId, guildId), eq(tempRoles.userId, user.id))
        : eq(tempRoles.guildId, guildId);
      const rows = await ctx.db.select().from(tempRoles).where(cond).limit(20);
      const embed = createNoriEmbed('Roles Temporales • Activos')
        .setTitle('Roles temporales registrados')
        .setDescription(
          rows.length === 0
            ? 'No hay roles temporales activos.'
            : rows
                .map(
                  (r) =>
                    `• <@${r.userId}> — <@&${r.roleId}> (expira <t:${Math.floor(
                      r.expiresAt.getTime() / 1000
                    )}:R>)`
                )
                .join('\n')
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      return true;
    }

    const targetUser = interaction.options.getUser('usuario', true);
    const role = interaction.options.getRole('rol', true);
    const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);

    if (sub === 'remove') {
      if (targetMember) {
        await targetMember.roles.remove(role.id, `Retirado por ${interaction.user.tag}`).catch(() => undefined);
      }
      await ctx.db
        .delete(tempRoles)
        .where(
          and(
            eq(tempRoles.guildId, guildId),
            eq(tempRoles.userId, targetUser.id),
            eq(tempRoles.roleId, role.id)
          )
        );
      await interaction.reply({
        content: `Rol temporal <@&${role.id}> retirado de <@${targetUser.id}>.`,
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    const durationRaw = interaction.options.getString('duracion', true);
    const reason = interaction.options.getString('razon') ?? 'Rol temporal';
    const durationMs = parseDurationMs(durationRaw);
    if (!durationMs) {
      await interaction.reply({
        content: 'Duración inválida. Usa formatos como `30m`, `2h`, `7d`.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }
    if (!targetMember) {
      await interaction.reply({ content: 'No encontré al usuario en el servidor.', flags: MessageFlags.Ephemeral });
      return true;
    }

    const expiresAt = new Date(Date.now() + durationMs);
    await targetMember.roles.add(role.id, `Rol temporal (${formatDuration(durationMs)}) — ${reason}`);
    await ctx.db.insert(tempRoles).values({
      guildId,
      userId: targetUser.id,
      roleId: role.id,
      assignedBy: interaction.user.id,
      reason,
      expiresAt
    });

    const embed = createNoriEmbed('Roles Temporales • Asignado')
      .setTitle('Rol temporal asignado')
      .addFields(
        { name: 'Usuario', value: `<@${targetUser.id}>`, inline: true },
        { name: 'Rol', value: `<@&${role.id}>`, inline: true },
        { name: 'Expira', value: `<t:${Math.floor(expiresAt.getTime() / 1000)}:R>`, inline: true },
        { name: 'Motivo', value: reason }
      );
    await ctx.logs.logGeneral(guildId, embed);
    await interaction.reply({ embeds: [embed] });
    return true;
  }
};
