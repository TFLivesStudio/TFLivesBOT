import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { PermissionFlagsBits } from 'discord.js';
import type { BotContext } from '../core/context';
import { logger } from '../core/logger';

export interface SessionUser {
  id: string;
  username: string;
  globalName?: string | null;
  avatar?: string | null;
  exp: number;
}

const SESSION_COOKIE = 'nori_session';
const STATE_COOKIE = 'nori_oauth_state';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 días

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function createSessionToken(user: Omit<SessionUser, 'exp'>, secret: string): string {
  const payload: SessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined, secret: string): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64, secret);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionUser;
    if (!parsed.id || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionUser(req: Request, secret: string): SessionUser | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE], secret);
}

export async function isAuthorizedDashboardUser(
  userId: string,
  ctx: BotContext
): Promise<boolean> {
  const guild = ctx.client.guilds.cache.get(ctx.env.DISCORD_GUILD_ID);
  if (!guild) return false;
  if (userId === guild.ownerId) return true;

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return false;

  const settings = await ctx.guildRepo.getSettings(guild.id);
  if (settings.adminRoleId) {
    return member.roles.cache.has(settings.adminRoleId);
  }
  // Si aún no se configura un rol Admin en el dashboard, permite temporalmente a Administradores de Discord
  return member.permissions.has(PermissionFlagsBits.Administrator);
}

function setCookie(
  res: Response,
  name: string,
  value: string,
  opts: { maxAgeSec: number; secure: boolean }
): void {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${opts.maxAgeSec}`
  ];
  if (opts.secure) parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

export function createRequireGuildAdmin(ctx: BotContext) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = getSessionUser(req, ctx.env.SESSION_SECRET);
    if (!user) {
      res.status(401).json({ error: 'No autenticado. Inicia sesión con Discord.' });
      return;
    }
    const authorized = await isAuthorizedDashboardUser(user.id, ctx);
    if (!authorized) {
      res.status(403).json({
        error: 'Acceso denegado. Solo el dueño del servidor o usuarios con el rol Admin configurado pueden acceder.'
      });
      return;
    }
    (req as Request & { sessionUser?: SessionUser }).sessionUser = user;
    next();
  };
}

export function registerAuthRoutes(app: import('express').Express, ctx: BotContext): void {
  const secureCookies = ctx.env.DASHBOARD_URL.startsWith('https://');
  const redirectUri = `${ctx.env.DASHBOARD_URL}/auth/callback`;

  app.get('/auth/login', (_req, res) => {
    const state = randomBytes(16).toString('hex');
    setCookie(res, STATE_COOKIE, state, { maxAgeSec: 600, secure: secureCookies });

    const params = new URLSearchParams({
      client_id: ctx.env.DISCORD_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify',
      state
    });
    res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
  });

  app.get('/auth/callback', async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const cookies = parseCookies(req.headers.cookie);

    if (!code || !state || !cookies[STATE_COOKIE] || cookies[STATE_COOKIE] !== state) {
      res.redirect('/?error=oauth_state');
      return;
    }

    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: ctx.env.DISCORD_CLIENT_ID,
          client_secret: ctx.env.DISCORD_CLIENT_SECRET,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri
        })
      });

      if (!tokenRes.ok) {
        logger.warn('auth', `Discord token exchange falló (${tokenRes.status})`);
        res.redirect('/?error=oauth_token');
        return;
      }

      const tokenData = (await tokenRes.json()) as { access_token: string };
      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` }
      });

      if (!userRes.ok) {
        res.redirect('/?error=oauth_user');
        return;
      }

      const discordUser = (await userRes.json()) as {
        id: string;
        username: string;
        global_name?: string | null;
        avatar?: string | null;
      };

      const sessionToken = createSessionToken(
        {
          id: discordUser.id,
          username: discordUser.username,
          globalName: discordUser.global_name ?? null,
          avatar: discordUser.avatar ?? null
        },
        ctx.env.SESSION_SECRET
      );

      setCookie(res, STATE_COOKIE, '', { maxAgeSec: 0, secure: secureCookies });
      setCookie(res, SESSION_COOKIE, sessionToken, {
        maxAgeSec: SESSION_TTL_SECONDS,
        secure: secureCookies
      });
      res.redirect('/');
    } catch (err) {
      logger.error('auth', 'Error en OAuth2 callback', err);
      res.redirect('/?error=oauth_error');
    }
  });

  app.post('/auth/logout', (_req, res) => {
    setCookie(res, SESSION_COOKIE, '', { maxAgeSec: 0, secure: secureCookies });
    res.json({ ok: true });
  });
}
