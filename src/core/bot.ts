import { Client, GatewayIntentBits, Options, Partials } from 'discord.js';

export function createDiscordClient(): Client {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.DirectMessages
    ],
    partials: [Partials.Channel, Partials.Message, Partials.GuildMember],
    // Optimización estricta para hosts de 256 MB de RAM / 25% CPU
    makeCache: Options.cacheWithLimits({
      ...Options.DefaultMakeCacheSettings,
      MessageManager: 50,
      GuildMemberManager: 200,
      UserManager: 200,
      ReactionManager: 0,
      PresenceManager: 0,
      GuildStickerManager: 0,
      GuildScheduledEventManager: 0,
      StageInstanceManager: 0,
      ThreadMemberManager: 0,
      AutoModerationRuleManager: 0
    }),
    sweepers: {
      ...Options.DefaultSweeperSettings,
      messages: {
        interval: 300, // cada 5 minutos
        lifetime: 900 // conserva mensajes máximo 15 minutos en caché
      },
      users: {
        interval: 600,
        filter: () => (user) => user.bot && user.id !== user.client.user?.id
      }
    }
  });
}
