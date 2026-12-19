import type { ChatInputCommandInteraction } from 'discord.js';
import type { BotContext } from '../../core/context';
import type { BotModule } from '../../core/module';

export interface MinigamePlugin {
  id: string;
  name: string;
  description: string;
  run(interaction: ChatInputCommandInteraction, ctx: BotContext): Promise<void>;
}

const plugins = new Map<string, MinigamePlugin>();

export function registerMinigamePlugin(plugin: MinigamePlugin): void {
  plugins.set(plugin.id, plugin);
}

/**
 * Scaffold modular listo para añadir minijuegos interactivos en el futuro.
 */
export const minigamesModule: BotModule = {
  key: 'minigames',
  name: 'Minijuegos (Próximamente)',
  description: 'Infraestructura modular lista para añadir minijuegos comunitarios. Desactivado por defecto.',
  defaultEnabled: false,
  defaultConfig: {},
  commands: [],
  register() {
    // Registro futuro usando `registerMinigamePlugin`
  }
};
