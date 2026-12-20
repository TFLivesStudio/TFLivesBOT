import type { Express } from 'express';
import { asc, desc, eq } from 'drizzle-orm';
import { ChannelType } from 'discord.js';
import { z } from 'zod';
import { BOT_VERSION, DEFAULT_RULES_MARKDOWN, DEFAULT_RULES_TITLE, type ModuleKey } from '../config/constants';
import {
  CARD_FONT_OPTIONS,
  CARD_LAYOUT_PRESETS,
  CARD_PRESETS,
  DEFAULT_BOOST_CARD_CONFIG,
  DEFAULT_WELCOME_CARD_CONFIG,
  mergeCardConfig,
  renderCustomCardPng,
  type ImageCardConfig
} from '../core/cardRenderer';
import type { BotContext } from '../core/context';
import { moderationCases, tickets, userLevels } from '../db/schema';
import { generateNoriReply } from '../modules/assistant/engine';
import { normalizeDomain } from '../modules/automod/engine';
import { sendBoostCard } from '../modules/boost';
import { sortLeaderboardTop10 } from '../modules/levels/calculator';
import { publishRulesToChannel } from '../modules/rules';
import { publishTicketPanelToChannel } from '../modules/tickets';
import { sendWelcomeCard } from '../modules/welcome';
import {
  createRequireGuildAdmin,
  getSessionUser,
  isAuthorizedDashboardUser,
  type SessionUser
} from './auth';

function asParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

const nullableSnowflake = z
  .string()
  .trim()
  .regex(/^\d{15,22}$/)
  .nullable()
  .optional()
  .or(z.literal('').transform(() => null));

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

const cardTextSchema = z.object({
  text: z.string().max(240),
  x: z.coerce.number().min(0).max(1400),
  y: z.coerce.number().min(0).max(700),
  fontSize: z.coerce.number().min(10).max(96),
  color: hexColor,
  align: z.enum(['left', 'center', 'right']),
  bold: z.boolean()
});

const cardConfigSchema = z.object({
  width: z.coerce.number().min(400).max(1400).default(900),
  height: z.coerce.number().min(200).max(700).default(340),
  backgroundPreset: z.enum(['tflives-blue', 'midnight', 'aurora', 'cyber-navy', 'obsidian']),
  backgroundUrl: z.string().max(850_000).default(''),
  overlayOpacity: z.coerce.number().min(0).max(0.85),
  borderColor: hexColor,
  fontFamily: z.string().min(1).max(60),
  avatar: z.object({
    x: z.coerce.number().min(0).max(1400),
    y: z.coerce.number().min(0).max(700),
    size: z.coerce.number().min(40).max(360),
    borderColor: hexColor,
    borderWidth: z.coerce.number().min(0).max(24)
  }),
  title: cardTextSchema,
  username: cardTextSchema,
  subtitle: cardTextSchema
});

const settingsSchema = z.object({
  adminRoleId: nullableSnowflake,
  ticketRoleId: nullableSnowflake,
  generalLogChannelId: nullableSnowflake,
  ticketLogChannelId: nullableSnowflake,
  welcomeChannelId: nullableSnowflake,
  welcomeMessageText: z.string().max(1800).optional(),
  boostChannelId: nullableSnowflake,
  rulesChannelId: nullableSnowflake,
  rulesTitle: z.string().max(250).optional(),
  rulesMarkdown: z.string().max(15000).optional(),
  levelUpChannelId: nullableSnowflake,
  levelUpMessagesEnabled: z.boolean().optional(),
  ticketCategoryId: nullableSnowflake,
  jtcChannelId: nullableSnowflake,
  jtcCategoryId: nullableSnowflake,
  boostMessageText: z.string().max(1800).optional(),
  boostEmbedTitle: z.string().max(250).optional(),
  boostEmbedDescription: z.string().max(1800).optional(),
  boostUseEmbed: z.boolean().optional(),
  defaultLanguage: z.enum(['es', 'en']).optional()
});

const modulePatchSchema = z.object({
  enabled: z.boolean().optional(),
  config: z.record(z.unknown()).optional()
});

const whitelistSchema = z.object({
  domain: z.string().min(3).max(120)
});

const levelRoleSchema = z.object({
  level: z.coerce.number().int().min(1).max(500),
  roleId: z.string().trim().regex(/^\d{15,22}$/)
});

const noriResponseSchema = z.object({
  category: z.string().min(1).max(50).default('general'),
  triggerKeywords: z.array(z.string().min(1).max(60)).min(1).max(30),
  channelId: nullableSnowflake,
  responseEs: z.string().min(1).max(1800),
  responseEn: z.string().min(1).max(1800),
  priority: z.coerce.number().int().min(0).max(100).default(10),
  enabled: z.boolean().default(true)
});

const channelContextSchema = z.object({
  label: z.string().max(100).default(''),
  description: z.string().max(1200).default(''),
  customRules: z.string().max(1200).default(''),
  allowAutoReply: z.boolean().default(true)
});

const rulesPublishSchema = z.object({
  channelId: nullableSnowflake,
  title: z.string().max(250).optional(),
  markdown: z.string().max(15000).optional()
});

export function registerApiRoutes(app: Express, ctx: BotContext): void {
  const guildId = ctx.env.DISCORD_GUILD_ID;
  const requireAdmin = createRequireGuildAdmin(ctx);

  app.get('/api/me', async (req, res) => {
    const user = getSessionUser(req, ctx.env.SESSION_SECRET);
    const guild = ctx.client.guilds.cache.get(guildId);
    if (!user) {
      res.json({ authenticated: false, authorized: false, user: null, guildName: guild?.name ?? 'TFLives' });
      return;
    }
    const authorized = await isAuthorizedDashboardUser(user.id, ctx);
    res.json({
      authenticated: true,
      authorized,
      user: {
        id: user.id,
        username: user.username,
        globalName: user.globalName,
        avatar: user.avatar
      },
      guildName: guild?.name ?? 'TFLives'
    });
  });

  app.get('/api/status', requireAdmin, async (_req, res) => {
    const guild = ctx.client.guilds.cache.get(guildId);
    const mem = process.memoryUsage();
    const cpu = process.cpuUsage();

    const channels = guild
      ? [...guild.channels.cache.values()]
          .filter(
            (c) =>
              c.type === ChannelType.GuildText ||
              c.type === ChannelType.GuildVoice ||
              c.type === ChannelType.GuildCategory ||
              c.type === ChannelType.GuildForum
          )
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type
          }))
      : [];

    const roles = guild
      ? [...guild.roles.cache.values()]
          .filter((r) => r.id !== guild.id)
          .sort((a, b) => b.position - a.position)
          .map((r) => ({ id: r.id, name: r.name, color: r.hexColor }))
      : [];

    res.json({
      online: ctx.client.isReady(),
      botTag: ctx.client.user?.tag ?? 'Nori',
      version: BOT_VERSION,
      pingMs: ctx.client.ws.ping,
      uptimeSeconds: Math.floor((Date.now() - ctx.startedAt.getTime()) / 1000),
      memory: {
        rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
        heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10
      },
      cpu: {
        userMs: Math.round(cpu.user / 1000),
        systemMs: Math.round(cpu.system / 1000)
      },
      guild: guild
        ? {
            id: guild.id,
            name: guild.name,
            memberCount: guild.memberCount,
            boostCount: guild.premiumSubscriptionCount ?? 0,
            boostTier: guild.premiumTier ?? 0
          }
        : null,
      channels,
      roles
    });
  });

  app.get('/api/modules', requireAdmin, async (_req, res) => {
    const list = await ctx.modules.listForGuild(guildId);
    res.json({ modules: list });
  });

  app.patch('/api/modules/:key', requireAdmin, async (req, res) => {
    const key = asParam(req.params.key) as ModuleKey;
    if (!ctx.modules.getDefinition(key)) {
      res.status(404).json({ error: 'Módulo no encontrado.' });
      return;
    }
    const parsed = modulePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', details: parsed.error.flatten() });
      return;
    }
    if (parsed.data.enabled === false && ctx.modules.isAlwaysActive(key)) {
      res.status(400).json({
        error: `El módulo "${key}" siempre debe permanecer activo y no puede desactivarse.`
      });
      return;
    }
    if (parsed.data.enabled !== undefined) {
      await ctx.modules.setEnabled(guildId, key, parsed.data.enabled);
    }
    if (parsed.data.config !== undefined) {
      await ctx.modules.updateConfig(guildId, key, parsed.data.config);
    }
    const updated = (await ctx.modules.listForGuild(guildId)).find((m) => m.key === key);
    res.json({ module: updated });
  });

  app.get('/api/settings', requireAdmin, async (_req, res) => {
    const settings = await ctx.guildRepo.getSettings(guildId);
    res.json({
      settings: {
        ...settings,
        rulesTitle: settings.rulesTitle || DEFAULT_RULES_TITLE,
        rulesMarkdown: settings.rulesMarkdown || DEFAULT_RULES_MARKDOWN
      }
    });
  });

  app.put('/api/settings', requireAdmin, async (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuración inválida', details: parsed.error.flatten() });
      return;
    }
    const updated = await ctx.guildRepo.updateSettings(guildId, parsed.data);
    res.json({ settings: updated });
  });

  // --- Módulo de Reglas (solo publicación manual) ---
  app.post('/api/rules/publish', requireAdmin, async (req, res) => {
    const parsed = rulesPublishSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos para publicar reglas.' });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (parsed.data.channelId !== undefined) patch.rulesChannelId = parsed.data.channelId;
    if (parsed.data.title !== undefined) patch.rulesTitle = parsed.data.title;
    if (parsed.data.markdown !== undefined) patch.rulesMarkdown = parsed.data.markdown;
    if (Object.keys(patch).length > 0) {
      await ctx.guildRepo.updateSettings(guildId, patch);
    }

    const result = await publishRulesToChannel(ctx, guildId, parsed.data.channelId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  // --- Tarjetas de imagen custom (Bienvenidas y Server Boost) ---
  app.get('/api/cards/:kind', requireAdmin, async (req, res) => {
    const kind = asParam(req.params.kind);
    if (kind !== 'welcome' && kind !== 'boost') {
      res.status(400).json({ error: 'Tipo de tarjeta inválido (usa welcome o boost).' });
      return;
    }
    const settings = await ctx.guildRepo.getSettings(guildId);
    const defaults = kind === 'welcome' ? DEFAULT_WELCOME_CARD_CONFIG : DEFAULT_BOOST_CARD_CONFIG;
    const raw = (kind === 'welcome' ? settings.welcomeCardConfig : settings.boostCardConfig) as
      | Partial<ImageCardConfig>
      | null;
    res.json({
      kind,
      config: mergeCardConfig(defaults, raw),
      fonts: CARD_FONT_OPTIONS,
      presets: CARD_PRESETS,
      layouts: CARD_LAYOUT_PRESETS
    });
  });

  app.put('/api/cards/:kind', requireAdmin, async (req, res) => {
    const kind = asParam(req.params.kind);
    if (kind !== 'welcome' && kind !== 'boost') {
      res.status(400).json({ error: 'Tipo de tarjeta inválido.' });
      return;
    }
    const parsed = cardConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Configuración de tarjeta inválida', details: parsed.error.flatten() });
      return;
    }
    const defaults = kind === 'welcome' ? DEFAULT_WELCOME_CARD_CONFIG : DEFAULT_BOOST_CARD_CONFIG;
    const merged = mergeCardConfig(defaults, parsed.data);
    await ctx.guildRepo.updateSettings(
      guildId,
      kind === 'welcome'
        ? { welcomeCardConfig: merged as unknown as Record<string, unknown> }
        : { boostCardConfig: merged as unknown as Record<string, unknown> }
    );
    res.json({ ok: true, config: merged });
  });

  app.post('/api/cards/:kind/preview', requireAdmin, async (req, res) => {
    const kind = asParam(req.params.kind);
    if (kind !== 'welcome' && kind !== 'boost') {
      res.status(400).json({ error: 'Tipo de tarjeta inválido.' });
      return;
    }
    const defaults = kind === 'welcome' ? DEFAULT_WELCOME_CARD_CONFIG : DEFAULT_BOOST_CARD_CONFIG;
    const parsed = cardConfigSchema.partial().safeParse(req.body ?? {});
    const merged = mergeCardConfig(defaults, parsed.success ? (parsed.data as Partial<ImageCardConfig>) : null);
    const guild = ctx.client.guilds.cache.get(guildId);
    const sessionUser = (req as typeof req & { sessionUser?: SessionUser }).sessionUser;

    const png = await renderCustomCardPng(merged, {
      user: sessionUser?.globalName || sessionUser?.username || 'Nori',
      username: sessionUser?.username || 'usuario_ejemplo',
      displayName: sessionUser?.globalName || sessionUser?.username || 'Usuario Ejemplo',
      server: guild?.name || 'TFLives',
      memberCount: guild?.memberCount || 128,
      boostCount: guild?.premiumSubscriptionCount || 14,
      boostTier: guild?.premiumTier || 3,
      avatarUrl:
        sessionUser?.id && sessionUser?.avatar
          ? `https://cdn.discordapp.com/avatars/${sessionUser.id}/${sessionUser.avatar}.png?size=256`
          : null
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(png);
  });

  app.post('/api/cards/:kind/test', requireAdmin, async (req, res) => {
    const kind = asParam(req.params.kind);
    if (kind !== 'welcome' && kind !== 'boost') {
      res.status(400).json({ error: 'Tipo de tarjeta inválido.' });
      return;
    }
    const guild = ctx.client.guilds.cache.get(guildId);
    const sessionUser = (req as typeof req & { sessionUser?: SessionUser }).sessionUser;
    if (!guild || !sessionUser) {
      res.status(400).json({ error: 'El bot aún no tiene el servidor en caché.' });
      return;
    }
    const member = await guild.members.fetch(sessionUser.id).catch(() => null);
    if (!member) {
      res.status(404).json({ error: 'No encontré tu usuario dentro del servidor.' });
      return;
    }
    const result = kind === 'welcome' ? await sendWelcomeCard(ctx, member) : await sendBoostCard(ctx, member);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, channelId: result.channelId });
  });

  app.get('/api/automod/whitelist', requireAdmin, async (_req, res) => {
    const domains = await ctx.guildRepo.listWhitelistDomains(guildId);
    res.json({ domains });
  });

  app.post('/api/automod/whitelist', requireAdmin, async (req, res) => {
    const parsed = whitelistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Dominio inválido' });
      return;
    }
    const domain = normalizeDomain(parsed.data.domain);
    if (!domain || !domain.includes('.')) {
      res.status(400).json({ error: 'Introduce un dominio válido (ej. modrinth.com).' });
      return;
    }
    const user = (req as typeof req & { sessionUser?: SessionUser }).sessionUser;
    await ctx.guildRepo.addWhitelistDomain(guildId, domain, user?.id ?? 'dashboard');
    const domains = await ctx.guildRepo.listWhitelistDomains(guildId);
    res.status(201).json({ domains });
  });

  app.delete('/api/automod/whitelist/:domain', requireAdmin, async (req, res) => {
    const domain = normalizeDomain(asParam(req.params.domain));
    await ctx.guildRepo.removeWhitelistDomain(guildId, domain);
    const domains = await ctx.guildRepo.listWhitelistDomains(guildId);
    res.json({ domains });
  });

  app.get('/api/levels/roles', requireAdmin, async (_req, res) => {
    const rewards = await ctx.guildRepo.listLevelRoleRewards(guildId);
    res.json({ rewards });
  });

  app.put('/api/levels/roles', requireAdmin, async (req, res) => {
    const parsed = levelRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de nivel/rol inválidos' });
      return;
    }
    await ctx.guildRepo.upsertLevelRoleReward(guildId, parsed.data.level, parsed.data.roleId);
    const rewards = await ctx.guildRepo.listLevelRoleRewards(guildId);
    res.json({ rewards });
  });

  app.delete('/api/levels/roles/:level', requireAdmin, async (req, res) => {
    const level = Number.parseInt(asParam(req.params.level), 10);
    if (!Number.isFinite(level) || level < 1) {
      res.status(400).json({ error: 'Nivel inválido' });
      return;
    }
    await ctx.guildRepo.removeLevelRoleReward(guildId, level);
    const rewards = await ctx.guildRepo.listLevelRoleRewards(guildId);
    res.json({ rewards });
  });

  app.get('/api/nori/responses', requireAdmin, async (_req, res) => {
    const responses = await ctx.guildRepo.listNoriResponses(guildId, false);
    res.json({ responses });
  });

  app.post('/api/nori/responses', requireAdmin, async (req, res) => {
    const parsed = noriResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Respuesta inválida', details: parsed.error.flatten() });
      return;
    }
    const created = await ctx.guildRepo.createNoriResponse(guildId, parsed.data);
    res.status(201).json({ response: created });
  });

  app.put('/api/nori/responses/:id', requireAdmin, async (req, res) => {
    const id = Number.parseInt(asParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }
    const parsed = noriResponseSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', details: parsed.error.flatten() });
      return;
    }
    const updated = await ctx.guildRepo.updateNoriResponse(guildId, id, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Respuesta no encontrada.' });
      return;
    }
    res.json({ response: updated });
  });

  app.delete('/api/nori/responses/:id', requireAdmin, async (req, res) => {
    const id = Number.parseInt(asParam(req.params.id), 10);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }
    await ctx.guildRepo.deleteNoriResponse(guildId, id);
    res.json({ ok: true });
  });

  app.get('/api/nori/contexts', requireAdmin, async (_req, res) => {
    const contexts = await ctx.guildRepo.listChannelContexts(guildId);
    res.json({ contexts });
  });

  app.put('/api/nori/contexts/:channelId', requireAdmin, async (req, res) => {
    const channelId = asParam(req.params.channelId).trim();
    if (!/^\d{15,22}$/.test(channelId)) {
      res.status(400).json({ error: 'ID de canal inválido.' });
      return;
    }
    const parsed = channelContextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Contexto inválido', details: parsed.error.flatten() });
      return;
    }
    const saved = await ctx.guildRepo.upsertChannelContext(guildId, channelId, parsed.data);
    res.json({ context: saved });
  });

  app.delete('/api/nori/contexts/:channelId', requireAdmin, async (req, res) => {
    const channelId = asParam(req.params.channelId).trim();
    await ctx.guildRepo.deleteChannelContext(guildId, channelId);
    res.json({ ok: true });
  });

  // --- Tickets overview & 1-click panel publish ---
  app.get('/api/tickets', requireAdmin, async (_req, res) => {
    const rows = await ctx.db
      .select()
      .from(tickets)
      .where(eq(tickets.guildId, guildId))
      .orderBy(desc(tickets.createdAt))
      .limit(30);
    const openCount = rows.filter((r) => r.status === 'open').length;
    res.json({ tickets: rows, openCount });
  });

  app.post('/api/tickets/panel', requireAdmin, async (req, res) => {
    const schema = z.object({ channelId: z.string().trim().regex(/^\d{15,22}$/) });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Selecciona un canal de texto válido.' });
      return;
    }
    const result = await publishTicketPanelToChannel(ctx, guildId, parsed.data.channelId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, channelId: result.channelId });
  });

  // --- Moderation recent cases ---
  app.get('/api/moderation/cases', requireAdmin, async (_req, res) => {
    const rows = await ctx.db
      .select()
      .from(moderationCases)
      .where(eq(moderationCases.guildId, guildId))
      .orderBy(desc(moderationCases.createdAt))
      .limit(25);
    res.json({ cases: rows });
  });

  // --- Live Top 10 Leaderboard ---
  app.get('/api/levels/leaderboard', requireAdmin, async (_req, res) => {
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

    const guild = ctx.client.guilds.cache.get(guildId);
    const ranked = sortLeaderboardTop10(rows).map((entry) => {
      const member = guild?.members.cache.get(entry.userId);
      const user = ctx.client.users.cache.get(entry.userId);
      return {
        ...entry,
        username: member?.displayName || user?.username || entry.userId
      };
    });
    res.json({ leaderboard: ranked });
  });

  // --- Live Nori Simulator ---
  app.post('/api/nori/simulate', requireAdmin, async (req, res) => {
    const schema = z.object({
      text: z.string().min(1).max(1000),
      channelId: z.string().optional().default('simulator')
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Escribe un mensaje para probar con Nori.' });
      return;
    }

    const guild = ctx.client.guilds.cache.get(guildId);
    const [responses, context, settings] = await Promise.all([
      ctx.guildRepo.listNoriResponses(guildId, true),
      parsed.data.channelId && parsed.data.channelId !== 'simulator'
        ? ctx.guildRepo.getChannelContext(guildId, parsed.data.channelId)
        : Promise.resolve(null),
      ctx.guildRepo.getSettings(guildId)
    ]);

    const result = await generateNoriReply({
      text: parsed.data.text,
      channelId: parsed.data.channelId || 'simulator',
      defaultLang: settings.defaultLanguage === 'en' ? 'en' : 'es',
      responses,
      channelContext: context,
      guildStats: guild
        ? {
            guildName: guild.name,
            memberCount: guild.memberCount,
            boostCount: guild.premiumSubscriptionCount ?? 0,
            boostTier: guild.premiumTier ?? 0
          }
        : undefined
    });

    res.json(result);
  });
}
