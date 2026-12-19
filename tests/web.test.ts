import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env';
import type { BotContext } from '../src/core/context';
import { createWebApp } from '../src/web/server';

describe('Servidor web integrado y validaciones de entorno', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const mockCtx = {
      env: parseEnv({
        DISCORD_TOKEN: 'mock_token_1234567890',
        DISCORD_CLIENT_ID: '123456789012345678',
        DISCORD_CLIENT_SECRET: 'mock_secret_1234',
        DISCORD_GUILD_ID: '123456789012345678',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/nori',
        PORT: '3000',
        DASHBOARD_URL: 'http://localhost:3000',
        SESSION_SECRET: 'super_secret_session_key_123456'
      }),
      client: {
        isReady: () => true,
        guilds: { cache: new Map() }
      },
      startedAt: new Date()
    } as unknown as BotContext;

    const app = createWebApp(mockCtx);
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('responde 200 OK en /health', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; bot: string; botReady: boolean };
    expect(body.status).toBe('ok');
    expect(body.bot).toBe('Nori');
    expect(body.botReady).toBe(true);
  });

  it('protege /api/settings devolviendo 401 si no hay sesión', async () => {
    const res = await fetch(`${baseUrl}/api/settings`);
    expect(res.status).toBe(401);
  });

  it('rechaza variables de entorno inválidas con mensaje claro', () => {
    expect(() => parseEnv({})).toThrow(/DISCORD_TOKEN/);
  });
});
