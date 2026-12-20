ALTER TABLE guild_settings
  ADD COLUMN IF NOT EXISTS welcome_channel_id TEXT,
  ADD COLUMN IF NOT EXISTS welcome_message_text TEXT DEFAULT '¡Bienvenido/a {user} a **{server}**! Ahora somos **{memberCount}** miembros. 💙',
  ADD COLUMN IF NOT EXISTS rules_channel_id TEXT,
  ADD COLUMN IF NOT EXISTS rules_title TEXT DEFAULT 'REGLAS OFICIALES DEL SERVIDOR — TFLIVES',
  ADD COLUMN IF NOT EXISTS rules_markdown TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS welcome_card_config JSONB,
  ADD COLUMN IF NOT EXISTS boost_card_config JSONB,
  ADD COLUMN IF NOT EXISTS level_up_channel_id TEXT,
  ADD COLUMN IF NOT EXISTS level_up_messages_enabled BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE temp_voice_channels
  ADD COLUMN IF NOT EXISTS control_message_id TEXT;
