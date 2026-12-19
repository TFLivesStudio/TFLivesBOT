import type { BotModule } from '../../core/module';

export type StreamPlatform = 'twitch' | 'youtube' | 'kick';

export interface StreamAlertSubscription {
  platform: StreamPlatform;
  channelHandle: string;
  discordChannelId: string;
  customMessage?: string;
}

export interface StreamStatusResult {
  platform: StreamPlatform;
  channelHandle: string;
  isLive: boolean;
  title?: string;
  gameName?: string;
  url?: string;
}

export interface StreamPlatformAdapter {
  readonly platform: StreamPlatform;
  checkLive(channelHandle: string): Promise<StreamStatusResult>;
}

const adapters = new Map<StreamPlatform, StreamPlatformAdapter>();

export function registerStreamAdapter(adapter: StreamPlatformAdapter): void {
  adapters.set(adapter.platform, adapter);
}

/**
 * Scaffold modular listo para conectar alertas de Twitch, YouTube y Kick en el futuro.
 */
export const streamAlertsModule: BotModule = {
  key: 'streamAlerts',
  name: 'Alertas de Streams (Próximamente)',
  description: 'Infraestructura lista para integrar alertas en vivo de Twitch, YouTube y Kick. Desactivado por defecto.',
  defaultEnabled: false,
  defaultConfig: {
    pollIntervalSeconds: 120,
    subscriptions: [] as StreamAlertSubscription[]
  },
  commands: [],
  register() {
    // Registro futuro de polling usando `registerStreamAdapter`
  }
};
