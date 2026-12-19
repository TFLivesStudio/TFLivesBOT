import type {
  ChatInputCommandInteraction,
  Interaction,
  RESTPostAPIChatInputApplicationCommandsJSONBody
} from 'discord.js';
import type { ModuleKey } from '../config/constants';
import type { GuildRepository } from '../db/repositories/guildRepo';
import type { BotContext } from './context';

export interface BotModule {
  key: ModuleKey;
  name: string;
  description: string;
  defaultEnabled: boolean;
  defaultConfig: Record<string, unknown>;
  commands: RESTPostAPIChatInputApplicationCommandsJSONBody[];
  register(ctx: BotContext): void;
  handleCommand?(interaction: ChatInputCommandInteraction, ctx: BotContext): Promise<boolean>;
  handleComponent?(interaction: Interaction, ctx: BotContext): Promise<boolean>;
  shutdown?(): Promise<void> | void;
}

interface CachedModuleState {
  enabled: boolean;
  config: Record<string, unknown>;
}

export class ModuleManager {
  private readonly definitions = new Map<ModuleKey, BotModule>();
  private readonly cache = new Map<string, CachedModuleState>();

  constructor(private readonly guildRepo: GuildRepository) {}

  registerDefinition(mod: BotModule): void {
    this.definitions.set(mod.key, mod);
  }

  getDefinitions(): BotModule[] {
    return Array.from(this.definitions.values());
  }

  getDefinition(key: ModuleKey): BotModule | undefined {
    return this.definitions.get(key);
  }

  getDefaultConfigsMap(): Partial<Record<ModuleKey, Record<string, unknown>>> {
    const map: Partial<Record<ModuleKey, Record<string, unknown>>> = {};
    for (const [key, mod] of this.definitions.entries()) {
      map[key] = mod.defaultConfig;
    }
    return map;
  }

  private cacheKey(guildId: string, key: ModuleKey): string {
    return `${guildId}:${key}`;
  }

  private async loadState(guildId: string, key: ModuleKey): Promise<CachedModuleState> {
    const ck = this.cacheKey(guildId, key);
    const cached = this.cache.get(ck);
    if (cached) return cached;

    const def = this.definitions.get(key);
    const row = await this.guildRepo.getModule(guildId, key);
    const state: CachedModuleState = row
      ? {
          enabled: row.enabled,
          config: { ...(def?.defaultConfig ?? {}), ...(row.config ?? {}) }
        }
      : {
          enabled: def?.defaultEnabled ?? false,
          config: { ...(def?.defaultConfig ?? {}) }
        };

    this.cache.set(ck, state);
    return state;
  }

  async isEnabled(guildId: string, key: ModuleKey): Promise<boolean> {
    const state = await this.loadState(guildId, key);
    return state.enabled;
  }

  async getConfig<T = Record<string, unknown>>(guildId: string, key: ModuleKey): Promise<T> {
    const state = await this.loadState(guildId, key);
    return state.config as unknown as T;
  }

  async setEnabled(guildId: string, key: ModuleKey, enabled: boolean): Promise<CachedModuleState> {
    const current = await this.loadState(guildId, key);
    const saved = await this.guildRepo.upsertModule(guildId, key, enabled, current.config);
    const next: CachedModuleState = { enabled: saved.enabled, config: saved.config };
    this.cache.set(this.cacheKey(guildId, key), next);
    return next;
  }

  async updateConfig(
    guildId: string,
    key: ModuleKey,
    patch: Record<string, unknown>
  ): Promise<CachedModuleState> {
    const current = await this.loadState(guildId, key);
    const merged = { ...current.config, ...patch };
    const saved = await this.guildRepo.upsertModule(guildId, key, current.enabled, merged);
    const next: CachedModuleState = { enabled: saved.enabled, config: saved.config };
    this.cache.set(this.cacheKey(guildId, key), next);
    return next;
  }

  async listForGuild(guildId: string): Promise<
    Array<{
      key: ModuleKey;
      name: string;
      description: string;
      enabled: boolean;
      defaultEnabled: boolean;
      config: Record<string, unknown>;
    }>
  > {
    const rows = await this.guildRepo.listModules(guildId);
    const rowMap = new Map(rows.map((r) => [r.moduleKey, r]));

    return this.getDefinitions().map((def) => {
      const row = rowMap.get(def.key);
      const state: CachedModuleState = row
        ? { enabled: row.enabled, config: { ...def.defaultConfig, ...(row.config ?? {}) } }
        : { enabled: def.defaultEnabled, config: { ...def.defaultConfig } };
      this.cache.set(this.cacheKey(guildId, def.key), state);
      return {
        key: def.key,
        name: def.name,
        description: def.description,
        enabled: state.enabled,
        defaultEnabled: def.defaultEnabled,
        config: state.config
      };
    });
  }

  invalidateGuild(guildId: string): void {
    const prefix = `${guildId}:`;
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) this.cache.delete(key);
    }
  }
}
