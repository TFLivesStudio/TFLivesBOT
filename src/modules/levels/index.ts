import { and, asc, desc, eq } from 'drizzle-orm';
import { Events, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { createNoriEmbed } from '../../core/embed';
import type { BotModule } from '../../core/module';
import { userLevels } from '../../db/schema';
import {
  getEligibleMilestoneRole,
  getLevelFromXp,
  getLevelProgress,
  renderProgressBar,
  sortLeaderboardTop10
} from './calculator';

const xpCooldowns = new Map<string, number>();

const commands = [
  new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Muestra tu nivel, barra de progreso y puntos XP')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario a consultar').setRequired(false))
    .toJSON(),
  new SlashCommandBuilder()
    .setName('nivel')
    .setDescription('Muestra tu nivel, barra de progreso y puntos XP')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario a consultar').setRequired(false))
    .toJSON(),
  new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Muestra el Top 10 de usuarios por XP (sin puestos repetidos)')
    .toJSON(),
  new SlashCommandBuilder()
    .setName('top')
    .setDescription('Muestra el Top 10 de usuarios por XP (sin puestos repetidos)')
    .toJSON()
];

export const levelsModule: BotModule = {
  key: 'levels',
  name: 'Niveles, XP y Top 10',
  description: 'Sistema de XP por actividad de texto con cooldown anti-spam, roles automáticos por metas (ej. 10, 30, 50) y Top 10 determinístico.',
  defaultEnabled: true,
  defaultConfig: {
    cooldownSeconds: 60,
    minXp: 15,
    maxXp: 25
  },
  commands,
  register(ctx) {
    ctx.client.on(Events.MessageCreate, async (message) => {
      if (!message.guild || message.author.bot || !message.member) return;
      if (message.content.trim().length < 2) return;
      const guildId = message.guild.id;
      if (!(await ctx.modules.isEnabled(guildId, 'levels'))) return;

      const cfg = await ctx.modules.getConfig<{
        cooldownSeconds: number;
        minXp: number;
        maxXp: number;
      }>(guildId, 'levels');

      const cooldownMs = Math.max(5, cfg.cooldownSeconds ?? 60) * 1000;
      const key = `${guildId}:${message.author.id}`;
      const now = Date.now();
      const last = xpCooldowns.get(key) ?? 0;
      if (now - last < cooldownMs) return;
      xpCooldowns.set(key, now);

      const minXp = Math.max(1, cfg.minXp ?? 15);
      const maxXp = Math.max(minXp, cfg.maxXp ?? 25);
      const gained = Math.floor(Math.random() * (maxXp - minXp + 1)) + minXp;

      const [existing] = await ctx.db
        .select()
        .from(userLevels)
        .where(and(eq(userLevels.guildId, guildId), eq(userLevels.userId, message.author.id)))
        .limit(1);

      const oldLevel = existing?.level ?? 0;
      const newXp = (existing?.xp ?? 0) + gained;
      const newLevel = getLevelFromXp(newXp);
      const timestamp = new Date(now);

      if (existing) {
        await ctx.db
          .update(userLevels)
          .set({ xp: newXp, level: newLevel, reachedXpAt: timestamp, updatedAt: timestamp })
          .where(and(eq(userLevels.guildId, guildId), eq(userLevels.userId, message.author.id)));
      } else {
        await ctx.db.insert(userLevels).values({
          guildId,
          userId: message.author.id,
          xp: newXp,
          level: newLevel,
          reachedXpAt: timestamp,
          updatedAt: timestamp
        });
      }

      if (newLevel > oldLevel) {
        const milestones = await ctx.guildRepo.listLevelRoleRewards(guildId);
        const eligible = getEligibleMilestoneRole(newLevel, milestones);
        let unlockedRoleLine = '';
        if (eligible && !message.member.roles.cache.has(eligible.roleId)) {
          await message.member.roles.add(eligible.roleId, `Meta de nivel ${eligible.level} alcanzada`).catch(() => undefined);
          unlockedRoleLine = `\n🏅 ¡Desbloqueaste el rango <@&${eligible.roleId}> (hito Nv. ${eligible.level})!`;
          // Quitar roles de hitos inferiores si existen para mantener el rango actual limpio
          for (const m of milestones) {
            if (m.roleId !== eligible.roleId && message.member.roles.cache.has(m.roleId)) {
              await message.member.roles.remove(m.roleId, 'Actualización de rango por meta de nivel').catch(() => undefined);
            }
          }
        }

        const settings = await ctx.guildRepo.getSettings(guildId);
        if (settings.levelUpMessagesEnabled) {
          const targetChannel = settings.levelUpChannelId
            ? await ctx.client.channels.fetch(settings.levelUpChannelId).catch(() => null)
            : message.channel;
          if (targetChannel && 'send' in targetChannel) {
            const lvlEmbed = createNoriEmbed('Nori • ¡Nuevo Nivel!')
              .setTitle('¡Subiste de nivel! ✨')
              .setDescription(
                `¡Felicidades <@${message.author.id}>! Ya eres **Nivel ${newLevel}** (${newXp.toLocaleString('es-ES')} XP).${unlockedRoleLine}`
              )
              .setThumbnail(message.author.displayAvatarURL());
            await (targetChannel as { send: (opts: unknown) => Promise<unknown> })
              .send({ embeds: [lvlEmbed] })
              .catch(() => undefined);
          }
        }
      }
    });
  },

  async handleCommand(interaction, ctx) {
    const cmd = interaction.commandName;
    if (!['rank', 'nivel', 'leaderboard', 'top'].includes(cmd) || !interaction.guild) return false;
    const guildId = interaction.guild.id;

    if (!(await ctx.modules.isEnabled(guildId, 'levels'))) {
      await interaction.reply({
        content: 'El módulo de niveles y XP está desactivado actualmente.',
        flags: MessageFlags.Ephemeral
      });
      return true;
    }

    if (cmd === 'rank' || cmd === 'nivel') {
      const targetUser = interaction.options.getUser('usuario') ?? interaction.user;
      const [row] = await ctx.db
        .select()
        .from(userLevels)
        .where(and(eq(userLevels.guildId, guildId), eq(userLevels.userId, targetUser.id)))
        .limit(1);

      const allRows = await ctx.db
        .select({
          userId: userLevels.userId,
          xp: userLevels.xp,
          reachedXpAt: userLevels.reachedXpAt
        })
        .from(userLevels)
        .where(eq(userLevels.guildId, guildId))
        .orderBy(desc(userLevels.xp), asc(userLevels.reachedXpAt), asc(userLevels.userId));

      const rankIdx = allRows.findIndex((r) => r.userId === targetUser.id);
      const rankDisplay = rankIdx >= 0 ? `#${rankIdx + 1} de ${allRows.length}` : 'Sin clasificar';

      const progress = getLevelProgress(row?.xp ?? 0);
      const milestones = await ctx.guildRepo.listLevelRoleRewards(guildId);
      const currentMilestone = getEligibleMilestoneRole(progress.level, milestones);
      const nextMilestone = [...milestones]
        .filter((m) => m.level > progress.level)
        .sort((a, b) => a.level - b.level)[0];
      const bar = renderProgressBar(progress.progressRatio, 12);
      const pct = Math.round(progress.progressRatio * 100);

      const embed = createNoriEmbed('Niveles • Progreso')
        .setTitle(`Nivel de ${targetUser.username}`)
        .setThumbnail(targetUser.displayAvatarURL())
        .addFields(
          { name: 'Puesto', value: `**${rankDisplay}**`, inline: true },
          { name: 'Nivel actual', value: `**${progress.level}**`, inline: true },
          { name: 'XP Total', value: `**${progress.totalXp.toLocaleString('es-ES')}**`, inline: true },
          {
            name: 'Rango por hito',
            value: currentMilestone ? `<@&${currentMilestone.roleId}> (Nv. ${currentMilestone.level})` : 'Ninguno aún',
            inline: true
          },
          {
            name: 'Próxima meta',
            value: nextMilestone ? `Nv. ${nextMilestone.level} (<@&${nextMilestone.roleId}>)` : '¡Máxima alcanzada!',
            inline: true
          },
          {
            name: `Progreso al nivel ${progress.level + 1}`,
            value: `\`${bar}\` **${pct}%** (${progress.xpIntoLevel}/${progress.xpNeeded} XP)`
          }
        );

      await interaction.reply({ embeds: [embed] });
      return true;
    }

    // /leaderboard o /top -> estrictamente Top 10 sin puestos repetidos
    const rows = await ctx.db
      .select({
        userId: userLevels.userId,
        xp: userLevels.xp,
        level: userLevels.level,
        reachedXpAt: userLevels.reachedXpAt
      })
      .from(userLevels)
      .where(eq(userLevels.guildId, guildId))
      .orderBy(desc(userLevels.xp), asc(userLevels.reachedXpAt), asc(userLevels.userId))
      .limit(10);

    const ranked = sortLeaderboardTop10(rows);
    const medals = ['🥇', '🥈', '🥉'];

    const description =
      ranked.length === 0
        ? 'Todavía no hay actividad registrada. ¡Habla en los canales de texto para aparecer en el Top 10!'
        : ranked
            .map((entry) => {
              const prefix = medals[entry.rank - 1] ?? `**#${entry.rank}**`;
              return `${prefix} <@${entry.userId}> — Nivel **${entry.level}** • **${entry.xp.toLocaleString('es-ES')}** XP`;
            })
            .join('\n');

    const embed = createNoriEmbed('Niveles • Top 10')
      .setTitle('Tabla de Clasificación — Top 10')
      .setDescription(description);

    await interaction.reply({ embeds: [embed] });
    return true;
  }
};
