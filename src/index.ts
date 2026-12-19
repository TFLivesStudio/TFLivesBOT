import { Events, MessageFlags, REST, Routes } from 'discord.js';
import { BOT_NAME, BOT_VERSION } from './config/constants';
import { loadEnv } from './config/env';
import { createDiscordClient } from './core/bot';
import type { BotContext } from './core/context';
import { logger, setLogLevel } from './core/logger';
import { ModuleManager } from './core/module';
import { withRetry } from './core/retry';
import { createDatabase } from './db/client';
import { runMigrations } from './db/migrate';
import { GuildRepository } from './db/repositories/guildRepo';
import { LogService } from './modules/logs/logService';
import { ALL_MODULES } from './modules/registry';
import { startWebServer } from './web/server';

async function registerGuildCommands(ctx: BotContext): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(ctx.env.DISCORD_TOKEN);
  const body = ALL_MODULES.flatMap((mod) => mod.commands);

  await withRetry(
    () =>
      rest.put(
        Routes.applicationGuildCommands(ctx.env.DISCORD_CLIENT_ID, ctx.env.DISCORD_GUILD_ID),
        { body }
      ),
    { scope: 'commands:register', retries: 3 }
  );

  logger.info('commands', `Registrados ${body.length} comandos slash en el servidor ${ctx.env.DISCORD_GUILD_ID}.`);
}

async function main(): Promise<void> {
  const env = loadEnv();
  setLogLevel(env.LOG_LEVEL);

  logger.info('boot', `Iniciando ${BOT_NAME} v${BOT_VERSION} (NODE_ENV=${env.NODE_ENV})...`);

  const dbConn = createDatabase(env.DATABASE_URL, env.DB_POOL_MAX);
  await runMigrations(dbConn.pool);

  const guildRepo = new GuildRepository(dbConn.db);
  const modules = new ModuleManager(guildRepo);
  for (const mod of ALL_MODULES) {
    modules.registerDefinition(mod);
  }

  await guildRepo.ensureGuildDefaults(
    env.DISCORD_GUILD_ID,
    env.DEFAULT_LANGUAGE,
    modules.getDefaultConfigsMap()
  );

  const client = createDiscordClient();
  const logs = new LogService(client, guildRepo);

  const ctx: BotContext = {
    env,
    client,
    db: dbConn.db,
    guildRepo,
    modules,
    logs,
    startedAt: new Date()
  };

  // Registrar listeners de todos los módulos
  for (const mod of ALL_MODULES) {
    mod.register(ctx);
  }

  // Enrutador central de comandos e interacciones de componentes
  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      if (interaction.isChatInputCommand()) {
        for (const mod of ALL_MODULES) {
          if (!mod.handleCommand) continue;
          const handled = await mod.handleCommand(interaction, ctx);
          if (handled) return;
        }
        return;
      }

      if (
        interaction.isButton() ||
        interaction.isStringSelectMenu() ||
        interaction.isUserSelectMenu() ||
        interaction.isModalSubmit()
      ) {
        for (const mod of ALL_MODULES) {
          if (!mod.handleComponent) continue;
          const handled = await mod.handleComponent(interaction, ctx);
          if (handled) return;
        }
      }
    } catch (err) {
      logger.error('interaction', 'Error procesando interacción de Discord', err);
      if (interaction.isRepliable()) {
        const msg = 'Ocurrió un error interno procesando tu solicitud. Por favor, inténtalo de nuevo.';
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply(msg).catch(() => undefined);
        } else {
          await interaction.reply({ content: msg, flags: MessageFlags.Ephemeral }).catch(() => undefined);
        }
      }
    }
  });

  client.on(Events.Error, (err) => {
    logger.error('discord', 'Error en el cliente de Discord', err);
  });

  client.once(Events.ClientReady, async (readyClient) => {
    logger.info('discord', `Conectado como ${readyClient.user.tag} (${readyClient.guilds.cache.size} servidor(es)).`);
    try {
      await registerGuildCommands(ctx);
    } catch (err) {
      logger.error('commands', 'No se pudieron registrar los comandos slash al iniciar', err);
    }
  });

  // Arrancar Dashboard + /health inmediatamente en PORT
  const webServer = await startWebServer(ctx);

  // Conectar a Discord con reintentos seguros ante fallos transitorios
  await withRetry(() => client.login(env.DISCORD_TOKEN), {
    scope: 'discord:login',
    retries: 4,
    baseDelayMs: 1500
  });

  const shutdown = async (signal: string) => {
    logger.info('shutdown', `Recibida señal ${signal}. Cerrando Nori de forma segura...`);
    for (const mod of ALL_MODULES) {
      try {
        await mod.shutdown?.();
      } catch {
        // Ignorar errores al cerrar
      }
    }
    webServer.close();
    client.destroy();
    await dbConn.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  process.on('unhandledRejection', (reason) => {
    logger.error('process', 'Promesa rechazada sin manejar (proceso protegido)', reason);
  });

  process.on('uncaughtException', (err) => {
    logger.error('process', 'Excepción no capturada (proceso protegido)', err);
  });
}

main().catch((err) => {
  logger.error('boot', 'Error fatal al arrancar Nori', err);
  process.exit(1);
});
