import type { Express } from 'express';
import { ChannelType } from 'discord.js';
import { z } from 'zod';
import { BOT_VERSION, type ModuleKey } from '../config/constants';
import type { BotContext } from '../core/context';
import { normalizeDomain } from '../modules/automod/engine';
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

const settingsSchema = z.object({
  adminRoleId: nullableSnowflake,
  ticketRoleId: nullableSnowflake,
  generalLogChannelId: nullableSnowflake,
  ticketLogChannelId: nullableSnowflake,
  boostChannelId: nullableSnowflake,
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
    const key = req.params.key as ModuleKey;
    if (!ctx.modules.getDefinition(key)) {
      res.status(404).json({ error: 'Módulo no encontrado.' });
      return;
    }
    const parsed = modulePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', details: parsed.error.flatten() });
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
    res.json({ settings });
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
}
