CREATE TABLE IF NOT EXISTS guild_settings (
  guild_id TEXT PRIMARY KEY,
  admin_role_id TEXT,
  ticket_role_id TEXT,
  general_log_channel_id TEXT,
  ticket_log_channel_id TEXT,
  boost_channel_id TEXT,
  ticket_category_id TEXT,
  jtc_channel_id TEXT,
  jtc_category_id TEXT,
  boost_message_text TEXT DEFAULT '¡Muchas gracias {user} por boostear **{server}**! Ahora tenemos {boostCount} boosts. 💙',
  boost_embed_title TEXT DEFAULT '¡Nuevo Server Boost! 🚀',
  boost_embed_description TEXT DEFAULT '¡Gracias {user} por apoyar a **{server}**! Con tu ayuda ya sumamos **{boostCount} boosts** (Nivel {boostTier}).',
  boost_use_embed BOOLEAN NOT NULL DEFAULT TRUE,
  default_language TEXT NOT NULL DEFAULT 'es',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS module_configs (
  guild_id TEXT NOT NULL,
  module_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, module_key)
);

CREATE TABLE IF NOT EXISTS moderation_cases (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  case_number INTEGER NOT NULL,
  target_user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  action TEXT NOT NULL,
  reason TEXT NOT NULL,
  compromised_account BOOLEAN NOT NULL DEFAULT FALSE,
  duration_ms BIGINT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS moderation_cases_guild_case_idx
  ON moderation_cases (guild_id, case_number);
CREATE INDEX IF NOT EXISTS moderation_cases_target_idx
  ON moderation_cases (guild_id, target_user_id, action, created_at);

CREATE TABLE IF NOT EXISTS automod_whitelist (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  added_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS automod_whitelist_guild_domain_idx
  ON automod_whitelist (guild_id, domain);

CREATE TABLE IF NOT EXISTS tickets (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  ticket_number INTEGER NOT NULL,
  creator_id TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  claimed_by TEXT,
  closed_by TEXT,
  close_reason TEXT,
  added_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS tickets_channel_id_idx ON tickets (channel_id);
CREATE UNIQUE INDEX IF NOT EXISTS tickets_guild_num_idx ON tickets (guild_id, ticket_number);
CREATE INDEX IF NOT EXISTS tickets_creator_status_idx ON tickets (guild_id, creator_id, status);

CREATE TABLE IF NOT EXISTS user_levels (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  level INTEGER NOT NULL DEFAULT 0,
  reached_xp_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, user_id)
);

CREATE INDEX IF NOT EXISTS user_levels_leaderboard_idx
  ON user_levels (guild_id, xp DESC, reached_xp_at ASC, user_id ASC);

CREATE TABLE IF NOT EXISTS level_role_rewards (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  level INTEGER NOT NULL,
  role_id TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS level_role_rewards_guild_level_idx
  ON level_role_rewards (guild_id, level);

CREATE TABLE IF NOT EXISTS autorole_configs (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'self',
  label TEXT NOT NULL DEFAULT '',
  emoji TEXT,
  panel_message_id TEXT
);

CREATE TABLE IF NOT EXISTS temp_roles (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  assigned_by TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Rol temporal',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS temp_roles_expires_idx ON temp_roles (expires_at);

CREATE TABLE IF NOT EXISTS temp_voice_channels (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nori_responses (
  id SERIAL PRIMARY KEY,
  guild_id TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  trigger_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  channel_id TEXT,
  response_es TEXT NOT NULL,
  response_en TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 10,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS nori_responses_guild_idx ON nori_responses (guild_id, enabled, priority DESC);

CREATE TABLE IF NOT EXISTS channel_contexts (
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  custom_rules TEXT NOT NULL DEFAULT '',
  allow_auto_reply BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (guild_id, channel_id)
);
