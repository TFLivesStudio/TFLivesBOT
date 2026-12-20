import { and, asc, desc, eq } from 'drizzle-orm';
import {
  DEFAULT_MODULE_STATES,
  DEFAULT_RULES_MARKDOWN,
  DEFAULT_RULES_TITLE,
  DEFAULT_WHITELIST_DOMAINS,
  type ModuleKey
} from '../../config/constants';
import {
  DEFAULT_BOOST_CARD_CONFIG,
  DEFAULT_WELCOME_CARD_CONFIG
} from '../../core/cardRenderer';
import type { Database } from '../client';
import {
  automodWhitelist,
  channelContexts,
  guildSettings,
  levelRoleRewards,
  moduleConfigs,
  noriResponses
} from '../schema';

export type GuildSettingsRow = typeof guildSettings.$inferSelect;
export type ModuleConfigRow = typeof moduleConfigs.$inferSelect;
export type NoriResponseRow = typeof noriResponses.$inferSelect;
export type ChannelContextRow = typeof channelContexts.$inferSelect;
export type LevelRoleRewardRow = typeof levelRoleRewards.$inferSelect;

export const DEFAULT_SEED_RESPONSES: Array<{
  category: string;
  triggerKeywords: string[];
  responseEs: string;
  responseEn: string;
  priority: number;
}> = [
  {
    category: 'general',
    triggerKeywords: ['hola', 'buenas', 'buenos dias', 'hello', 'hey', 'hi'],
    responseEs: '¡Hola! Soy **Nori**, la mascota oficial de TFLives 💙 ¿En qué te puedo ayudar hoy?',
    responseEn: 'Hi there! I am **Nori**, the official mascot of TFLives 💙 How can I help you today?',
    priority: 20
  },
  {
    category: 'general',
    triggerKeywords: ['ticket', 'soporte', 'ayuda', 'support', 'help'],
    responseEs: 'Si necesitas ayuda personalizada, abre un ticket desde el panel de soporte y elige la categoría correcta (puedes tener hasta **3 tickets abiertos** a la vez). Si yo no puedo resolverlo, llamaré al equipo de soporte.',
    responseEn: 'If you need personalized help, open a ticket from the support panel and choose the right category (you can keep up to **3 open tickets** at once). If I cannot solve it, I will ping our support team.',
    priority: 15
  },
  {
    category: 'bugs',
    triggerKeywords: ['bug', 'error', 'crash', 'crashea', 'fallo', 'no funciona', 'broken'],
    responseEs: '¡Gracias por avisar! Para ayudarte más rápido con este bug, compártenos: **1)** qué estabas haciendo, **2)** pasos para reproducirlo y **3)** capturas o logs del error si los tienes.',
    responseEn: 'Thanks for reporting! To help faster with this bug, please share: **1)** what you were doing, **2)** steps to reproduce it, and **3)** screenshots or error logs if you have them.',
    priority: 25
  },
  {
    category: 'general',
    triggerKeywords: ['modrinth', 'mods', 'modpack', 'descargar', 'download'],
    responseEs: 'Los enlaces oficiales de **modrinth.com** están permitidos en nuestra whitelist de automoderación. Si buscas un modpack o actualización oficial, revisa los canales fijados de TFLives.',
    responseEn: 'Official **modrinth.com** links are allowed in our automod whitelist. If you are looking for an official modpack or update, check the pinned TFLives channels.',
    priority: 18
  },
  {
    category: 'levels',
    triggerKeywords: ['nivel', 'xp', 'rank', 'ranking', 'top', 'leaderboard', 'level'],
    responseEs: 'Ganas XP al participar en los canales de texto del servidor (con un breve cooldown anti-spam). Usa `/rank` (o `/nivel`) para ver tu progreso y `/leaderboard` (o `/top`) para ver el **Top 10**.',
    responseEn: 'You earn XP by chatting in server text channels (with a short anti-spam cooldown). Use `/rank` to check your progress and `/leaderboard` (or `/top`) to view the **Top 10**.',
    priority: 16
  },
  {
    category: 'general',
    triggerKeywords: ['ip', 'servidor', 'entrar', 'conectar', 'server', 'join'],
    responseEs: 'Puedes consultar los datos de conexión y las reglas actualizadas en los canales informativos del servidor. Si no ves el canal o tienes problemas al entrar, abre un ticket en **Soporte General y Otros**.',
    responseEn: 'You can check connection details and up-to-date rules in the server information channels. If you cannot see the channel or have trouble joining, open a ticket under **General Support & Others**.',
    priority: 14
  }
];

export class GuildRepository {
  constructor(private readonly db: Database) {}

  async ensureGuildDefaults(
    guildId: string,
    defaultLanguage: 'es' | 'en' = 'es',
    moduleDefaultConfigs?: Partial<Record<ModuleKey, Record<string, unknown>>>
  ): Promise<GuildSettingsRow> {
    await this.db
      .insert(guildSettings)
      .values({
        guildId,
        defaultLanguage,
        rulesTitle: DEFAULT_RULES_TITLE,
        rulesMarkdown: DEFAULT_RULES_MARKDOWN,
        welcomeCardConfig: DEFAULT_WELCOME_CARD_CONFIG as unknown as Record<string, unknown>,
        boostCardConfig: DEFAULT_BOOST_CARD_CONFIG as unknown as Record<string, unknown>
      })
      .onConflictDoNothing({ target: guildSettings.guildId });

    // Si existía un registro v1 sin reglas cargadas, precargar las reglas oficiales de TFLives
    const currentSettings = await this.getSettings(guildId);
    const patch: Partial<Omit<GuildSettingsRow, 'guildId' | 'updatedAt'>> = {};
    if (!currentSettings.rulesMarkdown || currentSettings.rulesMarkdown.trim().length === 0) {
      patch.rulesTitle = currentSettings.rulesTitle || DEFAULT_RULES_TITLE;
      patch.rulesMarkdown = DEFAULT_RULES_MARKDOWN;
    }
    if (!currentSettings.welcomeCardConfig) {
      patch.welcomeCardConfig = DEFAULT_WELCOME_CARD_CONFIG as unknown as Record<string, unknown>;
    }
    if (!currentSettings.boostCardConfig) {
      patch.boostCardConfig = DEFAULT_BOOST_CARD_CONFIG as unknown as Record<string, unknown>;
    }
    if (Object.keys(patch).length > 0) {
      await this.updateSettings(guildId, patch);
    }

    for (const [key, enabled] of Object.entries(DEFAULT_MODULE_STATES) as Array<[ModuleKey, boolean]>) {
      await this.db
        .insert(moduleConfigs)
        .values({
          guildId,
          moduleKey: key,
          enabled,
          config: moduleDefaultConfigs?.[key] ?? {}
        })
        .onConflictDoNothing();
    }

    for (const domain of DEFAULT_WHITELIST_DOMAINS) {
      await this.db
        .insert(automodWhitelist)
        .values({ guildId, domain: domain.toLowerCase(), addedBy: 'system' })
        .onConflictDoNothing();
    }

    const existingResponses = await this.db
      .select({ id: noriResponses.id })
      .from(noriResponses)
      .where(eq(noriResponses.guildId, guildId))
      .limit(1);

    if (existingResponses.length === 0) {
      for (const seed of DEFAULT_SEED_RESPONSES) {
        await this.db.insert(noriResponses).values({
          guildId,
          category: seed.category,
          triggerKeywords: seed.triggerKeywords,
          responseEs: seed.responseEs,
          responseEn: seed.responseEn,
          priority: seed.priority,
          enabled: true
        });
      }
    }

    return this.getSettings(guildId);
  }

  async getSettings(guildId: string): Promise<GuildSettingsRow> {
    const rows = await this.db
      .select()
      .from(guildSettings)
      .where(eq(guildSettings.guildId, guildId))
      .limit(1);
    if (rows[0]) return rows[0];

    const inserted = await this.db
      .insert(guildSettings)
      .values({ guildId })
      .onConflictDoNothing({ target: guildSettings.guildId })
      .returning();

    if (inserted[0]) return inserted[0];
    const retry = await this.db
      .select()
      .from(guildSettings)
      .where(eq(guildSettings.guildId, guildId))
      .limit(1);
    return retry[0];
  }

  async updateSettings(
    guildId: string,
    patch: Partial<Omit<GuildSettingsRow, 'guildId' | 'updatedAt'>>
  ): Promise<GuildSettingsRow> {
    await this.getSettings(guildId);
    const [updated] = await this.db
      .update(guildSettings)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(guildSettings.guildId, guildId))
      .returning();
    return updated;
  }

  async listModules(guildId: string): Promise<ModuleConfigRow[]> {
    return this.db
      .select()
      .from(moduleConfigs)
      .where(eq(moduleConfigs.guildId, guildId))
      .orderBy(asc(moduleConfigs.moduleKey));
  }

  async getModule(guildId: string, moduleKey: string): Promise<ModuleConfigRow | null> {
    const rows = await this.db
      .select()
      .from(moduleConfigs)
      .where(and(eq(moduleConfigs.guildId, guildId), eq(moduleConfigs.moduleKey, moduleKey)))
      .limit(1);
    return rows[0] ?? null;
  }

  async upsertModule(
    guildId: string,
    moduleKey: string,
    enabled: boolean,
    config: Record<string, unknown>
  ): Promise<ModuleConfigRow> {
    const [row] = await this.db
      .insert(moduleConfigs)
      .values({ guildId, moduleKey, enabled, config, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [moduleConfigs.guildId, moduleConfigs.moduleKey],
        set: { enabled, config, updatedAt: new Date() }
      })
      .returning();
    return row;
  }

  async listWhitelistDomains(guildId: string): Promise<string[]> {
    const rows = await this.db
      .select({ domain: automodWhitelist.domain })
      .from(automodWhitelist)
      .where(eq(automodWhitelist.guildId, guildId))
      .orderBy(asc(automodWhitelist.domain));
    return rows.map((r) => r.domain);
  }

  async addWhitelistDomain(guildId: string, domain: string, addedBy: string): Promise<void> {
    await this.db
      .insert(automodWhitelist)
      .values({ guildId, domain: domain.toLowerCase(), addedBy })
      .onConflictDoNothing();
  }

  async removeWhitelistDomain(guildId: string, domain: string): Promise<boolean> {
    const deleted = await this.db
      .delete(automodWhitelist)
      .where(
        and(eq(automodWhitelist.guildId, guildId), eq(automodWhitelist.domain, domain.toLowerCase()))
      )
      .returning({ id: automodWhitelist.id });
    return deleted.length > 0;
  }

  async listLevelRoleRewards(guildId: string): Promise<LevelRoleRewardRow[]> {
    return this.db
      .select()
      .from(levelRoleRewards)
      .where(eq(levelRoleRewards.guildId, guildId))
      .orderBy(asc(levelRoleRewards.level));
  }

  async upsertLevelRoleReward(guildId: string, level: number, roleId: string): Promise<LevelRoleRewardRow> {
    const [row] = await this.db
      .insert(levelRoleRewards)
      .values({ guildId, level, roleId })
      .onConflictDoUpdate({
        target: [levelRoleRewards.guildId, levelRoleRewards.level],
        set: { roleId }
      })
      .returning();
    return row;
  }

  async removeLevelRoleReward(guildId: string, level: number): Promise<boolean> {
    const deleted = await this.db
      .delete(levelRoleRewards)
      .where(and(eq(levelRoleRewards.guildId, guildId), eq(levelRoleRewards.level, level)))
      .returning({ id: levelRoleRewards.id });
    return deleted.length > 0;
  }

  async listNoriResponses(guildId: string, onlyEnabled = false): Promise<NoriResponseRow[]> {
    const cond = onlyEnabled
      ? and(eq(noriResponses.guildId, guildId), eq(noriResponses.enabled, true))
      : eq(noriResponses.guildId, guildId);
    return this.db
      .select()
      .from(noriResponses)
      .where(cond)
      .orderBy(desc(noriResponses.priority), asc(noriResponses.id));
  }

  async createNoriResponse(
    guildId: string,
    input: {
      category: string;
      triggerKeywords: string[];
      channelId?: string | null;
      responseEs: string;
      responseEn: string;
      priority: number;
      enabled: boolean;
    }
  ): Promise<NoriResponseRow> {
    const [row] = await this.db
      .insert(noriResponses)
      .values({
        guildId,
        category: input.category,
        triggerKeywords: input.triggerKeywords,
        channelId: input.channelId ?? null,
        responseEs: input.responseEs,
        responseEn: input.responseEn,
        priority: input.priority,
        enabled: input.enabled,
        updatedAt: new Date()
      })
      .returning();
    return row;
  }

  async updateNoriResponse(
    guildId: string,
    id: number,
    patch: Partial<{
      category: string;
      triggerKeywords: string[];
      channelId: string | null;
      responseEs: string;
      responseEn: string;
      priority: number;
      enabled: boolean;
    }>
  ): Promise<NoriResponseRow | null> {
    const [row] = await this.db
      .update(noriResponses)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(noriResponses.guildId, guildId), eq(noriResponses.id, id)))
      .returning();
    return row ?? null;
  }

  async deleteNoriResponse(guildId: string, id: number): Promise<boolean> {
    const deleted = await this.db
      .delete(noriResponses)
      .where(and(eq(noriResponses.guildId, guildId), eq(noriResponses.id, id)))
      .returning({ id: noriResponses.id });
    return deleted.length > 0;
  }

  async listChannelContexts(guildId: string): Promise<ChannelContextRow[]> {
    return this.db
      .select()
      .from(channelContexts)
      .where(eq(channelContexts.guildId, guildId))
      .orderBy(asc(channelContexts.channelId));
  }

  async getChannelContext(guildId: string, channelId: string): Promise<ChannelContextRow | null> {
    const rows = await this.db
      .select()
      .from(channelContexts)
      .where(and(eq(channelContexts.guildId, guildId), eq(channelContexts.channelId, channelId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async upsertChannelContext(
    guildId: string,
    channelId: string,
    input: {
      label: string;
      description: string;
      customRules: string;
      allowAutoReply: boolean;
    }
  ): Promise<ChannelContextRow> {
    const [row] = await this.db
      .insert(channelContexts)
      .values({ guildId, channelId, ...input, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [channelContexts.guildId, channelContexts.channelId],
        set: { ...input, updatedAt: new Date() }
      })
      .returning();
    return row;
  }

  async deleteChannelContext(guildId: string, channelId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(channelContexts)
      .where(and(eq(channelContexts.guildId, guildId), eq(channelContexts.channelId, channelId)))
      .returning({ channelId: channelContexts.channelId });
    return deleted.length > 0;
  }
}
