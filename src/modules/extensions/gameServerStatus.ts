import type { BotModule } from '../../core/module';

export interface GameServerTarget {
  id: string;
  name: string;
  game: 'minecraft' | 'rust' | 'ark' | 'custom';
  host: string;
  port: number;
  discordChannelId?: string;
}

export interface GameServerStatus {
  targetId: string;
  online: boolean;
  playersOnline: number;
  playersMax: number;
  motd?: string;
}

export interface GameServerStatusAdapter {
  readonly game: GameServerTarget['game'];
  query(target: GameServerTarget): Promise<GameServerStatus>;
}

const statusAdapters = new Map<GameServerTarget['game'], GameServerStatusAdapter>();

export function registerGameServerAdapter(adapter: GameServerStatusAdapter): void {
  statusAdapters.set(adapter.game, adapter);
}

/**
 * Scaffold modular listo para consultar el estado de servidores de juegos en el futuro.
 */
export const gameServerStatusModule: BotModule = {
  key: 'gameServerStatus',
  name: 'Estado de Servidores de Juegos (Próximamente)',
  description: 'Infraestructura modular lista para monitorear servidores de Minecraft u otros juegos. Desactivado por defecto.',
  defaultEnabled: false,
  defaultConfig: {
    pollIntervalSeconds: 60,
    servers: [] as GameServerTarget[]
  },
  commands: [],
  register() {
    // Registro futuro usando `registerGameServerAdapter`
  }
};
