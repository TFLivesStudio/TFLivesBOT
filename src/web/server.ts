import express, { type Express } from 'express';
import { join } from 'node:path';
import type { Server } from 'node:http';
import { BOT_VERSION } from '../config/constants';
import type { BotContext } from '../core/context';
import { logger } from '../core/logger';
import { registerApiRoutes } from './api';
import { registerAuthRoutes } from './auth';

export function createWebApp(ctx: BotContext): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // Endpoint público para keep-alive y monitoreo (Bot-Hosting, Railway, Docker HEALTHCHECK)
  app.get('/health', (_req, res) => {
    const mem = process.memoryUsage();
    res.status(200).json({
      status: 'ok',
      bot: 'Nori',
      version: BOT_VERSION,
      botReady: ctx.client.isReady(),
      uptimeSeconds: Math.floor((Date.now() - ctx.startedAt.getTime()) / 1000),
      memoryMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10
    });
  });

  registerAuthRoutes(app, ctx);
  registerApiRoutes(app, ctx);

  const publicDir = join(__dirname, 'public');
  app.use(express.static(publicDir));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado' });
  });

  app.get('*', (_req, res) => {
    res.sendFile(join(publicDir, 'index.html'));
  });

  return app;
}

export function startWebServer(ctx: BotContext): Promise<Server> {
  const app = createWebApp(ctx);
  return new Promise((resolve) => {
    const server = app.listen(ctx.env.PORT, '0.0.0.0', () => {
      logger.info('web', `Dashboard y /health activos en http://0.0.0.0:${ctx.env.PORT}`);
      resolve(server);
    });
  });
}
