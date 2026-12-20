import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex
} from 'drizzle-orm/pg-core';

export const guildSettings = pgTable('guild_settings', {
  guildId: text('guild_id').primaryKey(),
  adminRoleId: text('admin_role_id'),
  ticketRoleId: text('ticket_role_id'),
  generalLogChannelId: text('general_log_channel_id'),
  ticketLogChannelId: text('ticket_log_channel_id'),
  welcomeChannelId: text('welcome_channel_id'),
  welcomeMessageText: text('welcome_message_text').default('¡Bienvenido/a {user} a **{server}**! Ahora somos **{memberCount}** miembros. 💙'),
  boostChannelId: text('boost_channel_id'),
  rulesChannelId: text('rules_channel_id'),
  rulesTitle: text('rules_title').default('REGLAS OFICIALES DEL SERVIDOR — TFLIVES'),
  rulesMarkdown: text('rules_markdown').default(''),
  welcomeCardConfig: jsonb('welcome_card_config').$type<Record<string, unknown> | null>(),
  boostCardConfig: jsonb('boost_card_config').$type<Record<string, unknown> | null>(),
  levelUpChannelId: text('level_up_channel_id'),
  levelUpMessagesEnabled: boolean('level_up_messages_enabled').notNull().default(true),
  ticketCategoryId: text('ticket_category_id'),
  jtcChannelId: text('jtc_channel_id'),
  jtcCategoryId: text('jtc_category_id'),
  boostMessageText: text('boost_message_text').default('¡Muchas gracias {user} por boostear **{server}**! Ahora tenemos {boostCount} boosts. 💙'),
  boostEmbedTitle: text('boost_embed_title').default('¡Nuevo Server Boost! 🚀'),
  boostEmbedDescription: text('boost_embed_description').default('¡Gracias {user} por apoyar a **{server}**! Con tu ayuda ya sumamos **{boostCount} boosts** (Nivel {boostTier}).'),
  boostUseEmbed: boolean('boost_use_embed').notNull().default(true),
  defaultLanguage: text('default_language').notNull().default('es'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const moduleConfigs = pgTable(
  'module_configs',
  {
    guildId: text('guild_id').notNull(),
    moduleKey: text('module_key').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.guildId, table.moduleKey] })
  })
);

export const moderationCases = pgTable(
  'moderation_cases',
  {
    id: serial('id').primaryKey(),
    guildId: text('guild_id').notNull(),
    caseNumber: integer('case_number').notNull(),
    targetUserId: text('target_user_id').notNull(),
    moderatorId: text('moderator_id').notNull(),
    action: text('action').notNull(), // warn | timeout | purge | kick | ban | softban | automod
    reason: text('reason').notNull(),
    compromisedAccount: boolean('compromised_account').notNull().default(false),
    durationMs: bigint('duration_ms', { mode: 'number' }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    guildCaseIdx: uniqueIndex('moderation_cases_guild_case_idx').on(table.guildId, table.caseNumber)
  })
);

export const automodWhitelist = pgTable(
  'automod_whitelist',
  {
    id: serial('id').primaryKey(),
    guildId: text('guild_id').notNull(),
    domain: text('domain').notNull(),
    addedBy: text('added_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    guildDomainIdx: uniqueIndex('automod_whitelist_guild_domain_idx').on(table.guildId, table.domain)
  })
);

export const tickets = pgTable(
  'tickets',
  {
    id: serial('id').primaryKey(),
    guildId: text('guild_id').notNull(),
    channelId: text('channel_id').notNull(),
    ticketNumber: integer('ticket_number').notNull(),
    creatorId: text('creator_id').notNull(),
    category: text('category').notNull(),
    status: text('status').notNull().default('open'), // open | closed
    claimedBy: text('claimed_by'),
    closedBy: text('closed_by'),
    closeReason: text('close_reason'),
    addedUserIds: jsonb('added_user_ids').$type<string[]>().notNull().default([]),
    formData: jsonb('form_data').$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true })
  },
  (table) => ({
    channelIdx: uniqueIndex('tickets_channel_id_idx').on(table.channelId),
    guildNumIdx: uniqueIndex('tickets_guild_num_idx').on(table.guildId, table.ticketNumber)
  })
);

export const userLevels = pgTable(
  'user_levels',
  {
    guildId: text('guild_id').notNull(),
    userId: text('user_id').notNull(),
    xp: integer('xp').notNull().default(0),
    level: integer('level').notNull().default(0),
    reachedXpAt: timestamp('reached_xp_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.guildId, table.userId] })
  })
);

export const levelRoleRewards = pgTable(
  'level_role_rewards',
  {
    id: serial('id').primaryKey(),
    guildId: text('guild_id').notNull(),
    level: integer('level').notNull(),
    roleId: text('role_id').notNull()
  },
  (table) => ({
    guildLevelIdx: uniqueIndex('level_role_rewards_guild_level_idx').on(table.guildId, table.level)
  })
);

export const autoroleConfigs = pgTable('autorole_configs', {
  id: serial('id').primaryKey(),
  guildId: text('guild_id').notNull(),
  roleId: text('role_id').notNull(),
  kind: text('kind').notNull().default('self'), // join | self
  label: text('label').notNull().default(''),
  emoji: text('emoji'),
  panelMessageId: text('panel_message_id')
});

export const tempRoles = pgTable('temp_roles', {
  id: serial('id').primaryKey(),
  guildId: text('guild_id').notNull(),
  userId: text('user_id').notNull(),
  roleId: text('role_id').notNull(),
  assignedBy: text('assigned_by').notNull(),
  reason: text('reason').notNull().default('Rol temporal'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const tempVoiceChannels = pgTable('temp_voice_channels', {
  channelId: text('channel_id').primaryKey(),
  guildId: text('guild_id').notNull(),
  ownerId: text('owner_id').notNull(),
  controlMessageId: text('control_message_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const noriResponses = pgTable('nori_responses', {
  id: serial('id').primaryKey(),
  guildId: text('guild_id').notNull(),
  category: text('category').notNull().default('general'),
  triggerKeywords: jsonb('trigger_keywords').$type<string[]>().notNull().default([]),
  channelId: text('channel_id'),
  responseEs: text('response_es').notNull(),
  responseEn: text('response_en').notNull(),
  priority: integer('priority').notNull().default(10),
  enabled: boolean('enabled').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export const channelContexts = pgTable(
  'channel_contexts',
  {
    guildId: text('guild_id').notNull(),
    channelId: text('channel_id').notNull(),
    label: text('label').notNull().default(''),
    description: text('description').notNull().default(''),
    customRules: text('custom_rules').notNull().default(''),
    allowAutoReply: boolean('allow_auto_reply').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.guildId, table.channelId] })
  })
);
