package db

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Repository struct {
	pool *pgxpool.Pool
}

func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

func structToMap(v any) map[string]any {
	b, err := json.Marshal(v)
	if err != nil {
		return map[string]any{}
	}
	var out map[string]any
	if err := json.Unmarshal(b, &out); err != nil {
		return map[string]any{}
	}
	return out
}

func (r *Repository) EnsureGuildDefaults(ctx context.Context, guildID, defaultLang string, modDefaults map[config.ModuleKey]map[string]any) (*GuildSettings, error) {
	welcomeJSON, _ := json.Marshal(core.DefaultWelcomeCardConfig())
	boostJSON, _ := json.Marshal(core.DefaultBoostCardConfig())

	_, err := r.pool.Exec(ctx, `
		INSERT INTO guild_settings (guild_id, default_language, rules_title, rules_markdown, welcome_card_config, boost_card_config)
		VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
		ON CONFLICT (guild_id) DO NOTHING
	`, guildID, defaultLang, config.DefaultRulesTitle, config.DefaultRulesMarkdown, welcomeJSON, boostJSON)
	if err != nil {
		return nil, err
	}

	settings, err := r.GetSettings(ctx, guildID)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(settings.RulesMarkdown) == "" {
		settings.RulesTitle = config.DefaultRulesTitle
		settings.RulesMarkdown = config.DefaultRulesMarkdown
		_, _ = r.pool.Exec(ctx, `UPDATE guild_settings SET rules_title = $2, rules_markdown = $3, updated_at = NOW() WHERE guild_id = $1`, guildID, settings.RulesTitle, settings.RulesMarkdown)
	}
	if len(settings.WelcomeCardConfig) == 0 {
		settings.WelcomeCardConfig = structToMap(core.DefaultWelcomeCardConfig())
		_, _ = r.pool.Exec(ctx, `UPDATE guild_settings SET welcome_card_config = $2::jsonb WHERE guild_id = $1`, guildID, welcomeJSON)
	}
	if len(settings.BoostCardConfig) == 0 {
		settings.BoostCardConfig = structToMap(core.DefaultBoostCardConfig())
		_, _ = r.pool.Exec(ctx, `UPDATE guild_settings SET boost_card_config = $2::jsonb WHERE guild_id = $1`, guildID, boostJSON)
	}

	for key, enabled := range config.DefaultModuleStates {
		cfg := modDefaults[key]
		if cfg == nil {
			cfg = map[string]any{}
		}
		raw, _ := json.Marshal(cfg)
		_, _ = r.pool.Exec(ctx, `
			INSERT INTO module_configs (guild_id, module_key, enabled, config)
			VALUES ($1, $2, $3, $4::jsonb)
			ON CONFLICT (guild_id, module_key) DO NOTHING
		`, guildID, string(key), enabled, raw)
	}

	for _, domain := range config.DefaultWhitelistDomains {
		_, _ = r.pool.Exec(ctx, `
			INSERT INTO automod_whitelist (guild_id, domain, added_by)
			VALUES ($1, $2, 'system')
			ON CONFLICT (guild_id, domain) DO NOTHING
		`, guildID, strings.ToLower(domain))
	}

	var existing int
	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM nori_responses WHERE guild_id = $1`, guildID).Scan(&existing); err == nil && existing == 0 {
		seeds := []struct {
			cat, es, en string
			kws         []string
			prio        int
		}{
			{"general", "¡Hola! Soy **Nori**, la mascota oficial de TFLives 💙 ¿En qué te puedo ayudar hoy?", "Hi there! I am **Nori**, the official mascot of TFLives 💙 How can I help you today?", []string{"hola", "buenas", "hello", "hey", "hi"}, 20},
			{"general", "Si necesitas ayuda personalizada, abre un ticket desde el panel de soporte y elige la categoría correcta (hasta **3 tickets abiertos**).", "If you need personalized help, open a ticket from the support panel (up to **3 open tickets**).", []string{"ticket", "soporte", "ayuda", "support", "help"}, 15},
			{"bugs", "¡Gracias por avisar! Compártenos: **1)** qué estabas haciendo, **2)** pasos para reproducirlo y **3)** logs o capturas.", "Thanks for reporting! Share: **1)** what you were doing, **2)** steps to reproduce and **3)** logs or screenshots.", []string{"bug", "error", "crash", "crashea", "fallo", "broken"}, 25},
		}
		for _, s := range seeds {
			kwJSON, _ := json.Marshal(s.kws)
			_, _ = r.pool.Exec(ctx, `
				INSERT INTO nori_responses (guild_id, category, trigger_keywords, response_es, response_en, priority, enabled)
				VALUES ($1, $2, $3::jsonb, $4, $5, $6, TRUE)
			`, guildID, s.cat, kwJSON, s.es, s.en, s.prio)
		}
	}

	return settings, nil
}

func (r *Repository) GetSettings(ctx context.Context, guildID string) (*GuildSettings, error) {
	var s GuildSettings
	var welcomeRaw, boostRaw []byte
	var rulesTitle, rulesMD, welcomeMsg, boostMsg, boostTitle, boostDesc *string
	err := r.pool.QueryRow(ctx, `
		SELECT guild_id, admin_role_id, ticket_role_id, general_log_channel_id, ticket_log_channel_id,
			welcome_channel_id, welcome_message_text, boost_channel_id, rules_channel_id, rules_title, rules_markdown,
			welcome_card_config, boost_card_config, level_up_channel_id, level_up_messages_enabled,
			ticket_category_id, jtc_channel_id, jtc_category_id, boost_message_text, boost_embed_title,
			boost_embed_description, boost_use_embed, default_language, updated_at
		FROM guild_settings WHERE guild_id = $1
	`, guildID).Scan(
		&s.GuildID, &s.AdminRoleID, &s.TicketRoleID, &s.GeneralLogChannelID, &s.TicketLogChannelID,
		&s.WelcomeChannelID, &welcomeMsg, &s.BoostChannelID, &s.RulesChannelID, &rulesTitle, &rulesMD,
		&welcomeRaw, &boostRaw, &s.LevelUpChannelID, &s.LevelUpMessagesEnabled,
		&s.TicketCategoryID, &s.JTCChannelID, &s.JTCCategoryID, &boostMsg, &boostTitle,
		&boostDesc, &s.BoostUseEmbed, &s.DefaultLanguage, &s.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		_, _ = r.pool.Exec(ctx, `INSERT INTO guild_settings (guild_id) VALUES ($1) ON CONFLICT DO NOTHING`, guildID)
		return &GuildSettings{
			GuildID:                guildID,
			DefaultLanguage:        "es",
			BoostUseEmbed:          true,
			LevelUpMessagesEnabled: true,
			RulesTitle:             config.DefaultRulesTitle,
			RulesMarkdown:          config.DefaultRulesMarkdown,
			WelcomeCardConfig:      structToMap(core.DefaultWelcomeCardConfig()),
			BoostCardConfig:        structToMap(core.DefaultBoostCardConfig()),
			UpdatedAt:              time.Now().UTC(),
		}, nil
	}
	if err != nil {
		return nil, err
	}
	if welcomeMsg != nil {
		s.WelcomeMessageText = *welcomeMsg
	}
	if rulesTitle != nil {
		s.RulesTitle = *rulesTitle
	}
	if rulesMD != nil {
		s.RulesMarkdown = *rulesMD
	}
	if boostMsg != nil {
		s.BoostMessageText = *boostMsg
	}
	if boostTitle != nil {
		s.BoostEmbedTitle = *boostTitle
	}
	if boostDesc != nil {
		s.BoostEmbedDescription = *boostDesc
	}
	if len(welcomeRaw) > 0 {
		_ = json.Unmarshal(welcomeRaw, &s.WelcomeCardConfig)
	}
	if len(boostRaw) > 0 {
		_ = json.Unmarshal(boostRaw, &s.BoostCardConfig)
	}
	return &s, nil
}

func (r *Repository) UpdateSettingsPatch(ctx context.Context, guildID string, patch map[string]any) (*GuildSettings, error) {
	allowedCols := map[string]string{
		"adminRoleId":            "admin_role_id",
		"ticketRoleId":           "ticket_role_id",
		"generalLogChannelId":    "general_log_channel_id",
		"ticketLogChannelId":     "ticket_log_channel_id",
		"welcomeChannelId":       "welcome_channel_id",
		"welcomeMessageText":     "welcome_message_text",
		"boostChannelId":         "boost_channel_id",
		"rulesChannelId":         "rules_channel_id",
		"rulesTitle":             "rules_title",
		"rulesMarkdown":          "rules_markdown",
		"welcomeCardConfig":      "welcome_card_config",
		"boostCardConfig":        "boost_card_config",
		"levelUpChannelId":       "level_up_channel_id",
		"levelUpMessagesEnabled": "level_up_messages_enabled",
		"ticketCategoryId":       "ticket_category_id",
		"jtcChannelId":           "jtc_channel_id",
		"jtcCategoryId":          "jtc_category_id",
		"boostMessageText":       "boost_message_text",
		"boostEmbedTitle":        "boost_embed_title",
		"boostEmbedDescription":  "boost_embed_description",
		"boostUseEmbed":          "boost_use_embed",
		"defaultLanguage":        "default_language",
	}

	var sets []string
	args := []any{guildID}
	idx := 2
	for jsonKey, col := range allowedCols {
		val, ok := patch[jsonKey]
		if !ok {
			continue
		}
		if jsonKey == "welcomeCardConfig" || jsonKey == "boostCardConfig" {
			raw, err := json.Marshal(val)
			if err != nil {
				return nil, err
			}
			sets = append(sets, fmt.Sprintf("%s = $%d::jsonb", col, idx))
			args = append(args, raw)
		} else {
			sets = append(sets, fmt.Sprintf("%s = $%d", col, idx))
			args = append(args, val)
		}
		idx++
	}
	if len(sets) > 0 {
		sets = append(sets, "updated_at = NOW()")
		query := fmt.Sprintf("UPDATE guild_settings SET %s WHERE guild_id = $1", strings.Join(sets, ", "))
		if _, err := r.pool.Exec(ctx, query, args...); err != nil {
			return nil, err
		}
	}
	return r.GetSettings(ctx, guildID)
}

// --- ModuleStore implementation ---

func (r *Repository) ListModules(ctx context.Context, guildID string) ([]core.ModuleRow, error) {
	rows, err := r.pool.Query(ctx, `SELECT module_key, enabled, config FROM module_configs WHERE guild_id = $1 ORDER BY module_key ASC`, guildID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []core.ModuleRow
	for rows.Next() {
		var row core.ModuleRow
		var raw []byte
		if err := rows.Scan(&row.ModuleKey, &row.Enabled, &raw); err != nil {
			return nil, err
		}
		if len(raw) > 0 {
			_ = json.Unmarshal(raw, &row.Config)
		}
		if row.Config == nil {
			row.Config = map[string]any{}
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func (r *Repository) GetModule(ctx context.Context, guildID, moduleKey string) (*core.ModuleRow, error) {
	var row core.ModuleRow
	var raw []byte
	err := r.pool.QueryRow(ctx, `SELECT module_key, enabled, config FROM module_configs WHERE guild_id = $1 AND module_key = $2`, guildID, moduleKey).
		Scan(&row.ModuleKey, &row.Enabled, &raw)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &row.Config)
	}
	if row.Config == nil {
		row.Config = map[string]any{}
	}
	return &row, nil
}

func (r *Repository) UpsertModule(ctx context.Context, guildID, moduleKey string, enabled bool, cfg map[string]any) (*core.ModuleRow, error) {
	if cfg == nil {
		cfg = map[string]any{}
	}
	raw, _ := json.Marshal(cfg)
	_, err := r.pool.Exec(ctx, `
		INSERT INTO module_configs (guild_id, module_key, enabled, config, updated_at)
		VALUES ($1, $2, $3, $4::jsonb, NOW())
		ON CONFLICT (guild_id, module_key) DO UPDATE SET enabled = EXCLUDED.enabled, config = EXCLUDED.config, updated_at = NOW()
	`, guildID, moduleKey, enabled, raw)
	if err != nil {
		return nil, err
	}
	return &core.ModuleRow{ModuleKey: moduleKey, Enabled: enabled, Config: cfg}, nil
}

// --- Automod Whitelist ---

func (r *Repository) ListWhitelistDomains(ctx context.Context, guildID string) ([]string, error) {
	rows, err := r.pool.Query(ctx, `SELECT domain FROM automod_whitelist WHERE guild_id = $1 ORDER BY domain ASC`, guildID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var d string
		if err := rows.Scan(&d); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func (r *Repository) AddWhitelistDomain(ctx context.Context, guildID, domain, addedBy string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO automod_whitelist (guild_id, domain, added_by)
		VALUES ($1, $2, $3)
		ON CONFLICT (guild_id, domain) DO NOTHING
	`, guildID, strings.ToLower(domain), addedBy)
	return err
}

func (r *Repository) RemoveWhitelistDomain(ctx context.Context, guildID, domain string) (bool, error) {
	tag, err := r.pool.Exec(ctx, `DELETE FROM automod_whitelist WHERE guild_id = $1 AND domain = $2`, guildID, strings.ToLower(domain))
	return tag.RowsAffected() > 0, err
}

// --- Moderation Cases ---

func (r *Repository) CreateModerationCase(ctx context.Context, guildID, targetUserID, moderatorID, action, reason string, compromised bool, durationMs *int64) (int, error) {
	var caseNum int
	err := r.pool.QueryRow(ctx, `
		INSERT INTO moderation_cases (guild_id, case_number, target_user_id, moderator_id, action, reason, compromised_account, duration_ms, active)
		VALUES (
			$1,
			COALESCE((SELECT MAX(case_number) FROM moderation_cases WHERE guild_id = $1), 0) + 1,
			$2, $3, $4, $5, $6, $7, TRUE
		)
		RETURNING case_number
	`, guildID, targetUserID, moderatorID, action, reason, compromised, durationMs).Scan(&caseNum)
	return caseNum, err
}

func (r *Repository) CountRecentWarns(ctx context.Context, guildID, userID string, windowDays int) (int, error) {
	since := time.Now().UTC().Add(-time.Duration(windowDays) * 24 * time.Hour)
	var count int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM moderation_cases
		WHERE guild_id = $1 AND target_user_id = $2 AND active = TRUE AND created_at >= $3 AND action IN ('warn', 'automod')
	`, guildID, userID, since).Scan(&count)
	return count, err
}

func (r *Repository) ListModerationCases(ctx context.Context, guildID string, limit int) ([]ModerationCase, error) {
	if limit <= 0 {
		limit = 25
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id, guild_id, case_number, target_user_id, moderator_id, action, reason, compromised_account, duration_ms, active, created_at
		FROM moderation_cases WHERE guild_id = $1 ORDER BY created_at DESC LIMIT $2
	`, guildID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ModerationCase, 0)
	for rows.Next() {
		var c ModerationCase
		if err := rows.Scan(&c.ID, &c.GuildID, &c.CaseNumber, &c.TargetUserID, &c.ModeratorID, &c.Action, &c.Reason, &c.CompromisedAccount, &c.DurationMs, &c.Active, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) ListUserWarnings(ctx context.Context, guildID, userID string, limit int) ([]ModerationCase, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, guild_id, case_number, target_user_id, moderator_id, action, reason, compromised_account, duration_ms, active, created_at
		FROM moderation_cases WHERE guild_id = $1 AND target_user_id = $2 ORDER BY created_at DESC LIMIT $3
	`, guildID, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []ModerationCase
	for rows.Next() {
		var c ModerationCase
		if err := rows.Scan(&c.ID, &c.GuildID, &c.CaseNumber, &c.TargetUserID, &c.ModeratorID, &c.Action, &c.Reason, &c.CompromisedAccount, &c.DurationMs, &c.Active, &c.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (r *Repository) ClearUserWarnings(ctx context.Context, guildID, userID string) (int64, error) {
	tag, err := r.pool.Exec(ctx, `
		UPDATE moderation_cases SET active = FALSE
		WHERE guild_id = $1 AND target_user_id = $2 AND active = TRUE AND action IN ('warn', 'automod')
	`, guildID, userID)
	return tag.RowsAffected(), err
}

func (r *Repository) GetModerationCase(ctx context.Context, guildID string, caseNum int) (*ModerationCase, error) {
	var c ModerationCase
	err := r.pool.QueryRow(ctx, `
		SELECT id, guild_id, case_number, target_user_id, moderator_id, action, reason, compromised_account, duration_ms, active, created_at
		FROM moderation_cases WHERE guild_id = $1 AND case_number = $2
	`, guildID, caseNum).Scan(&c.ID, &c.GuildID, &c.CaseNumber, &c.TargetUserID, &c.ModeratorID, &c.Action, &c.Reason, &c.CompromisedAccount, &c.DurationMs, &c.Active, &c.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// --- Tickets ---

func (r *Repository) CountUserOpenTickets(ctx context.Context, guildID, userID string) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM tickets WHERE guild_id = $1 AND creator_id = $2 AND status = 'open'`, guildID, userID).Scan(&n)
	return n, err
}

func (r *Repository) NextTicketNumber(ctx context.Context, guildID string) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, `SELECT COALESCE(MAX(ticket_number), 0) + 1 FROM tickets WHERE guild_id = $1`, guildID).Scan(&n)
	return n, err
}

func (r *Repository) CreateTicket(ctx context.Context, t TicketRecord) error {
	addedRaw, _ := json.Marshal(t.AddedUserIDs)
	formRaw, _ := json.Marshal(t.FormData)
	_, err := r.pool.Exec(ctx, `
		INSERT INTO tickets (guild_id, channel_id, ticket_number, creator_id, category, status, added_user_ids, form_data)
		VALUES ($1, $2, $3, $4, $5, 'open', $6::jsonb, $7::jsonb)
	`, t.GuildID, t.ChannelID, t.TicketNumber, t.CreatorID, t.Category, addedRaw, formRaw)
	return err
}

func (r *Repository) GetTicketByChannel(ctx context.Context, channelID string) (*TicketRecord, error) {
	var t TicketRecord
	var addedRaw, formRaw []byte
	err := r.pool.QueryRow(ctx, `
		SELECT id, guild_id, channel_id, ticket_number, creator_id, category, status, claimed_by, closed_by, close_reason, added_user_ids, form_data, created_at, closed_at
		FROM tickets WHERE channel_id = $1
	`, channelID).Scan(&t.ID, &t.GuildID, &t.ChannelID, &t.TicketNumber, &t.CreatorID, &t.Category, &t.Status, &t.ClaimedBy, &t.ClosedBy, &t.CloseReason, &addedRaw, &formRaw, &t.CreatedAt, &t.ClosedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	_ = json.Unmarshal(addedRaw, &t.AddedUserIDs)
	_ = json.Unmarshal(formRaw, &t.FormData)
	return &t, nil
}

func (r *Repository) ListTickets(ctx context.Context, guildID string, limit int) ([]TicketRecord, error) {
	if limit <= 0 {
		limit = 30
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id, guild_id, channel_id, ticket_number, creator_id, category, status, claimed_by, closed_by, close_reason, added_user_ids, form_data, created_at, closed_at
		FROM tickets WHERE guild_id = $1 ORDER BY created_at DESC LIMIT $2
	`, guildID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]TicketRecord, 0)
	for rows.Next() {
		var t TicketRecord
		var addedRaw, formRaw []byte
		if err := rows.Scan(&t.ID, &t.GuildID, &t.ChannelID, &t.TicketNumber, &t.CreatorID, &t.Category, &t.Status, &t.ClaimedBy, &t.ClosedBy, &t.CloseReason, &addedRaw, &formRaw, &t.CreatedAt, &t.ClosedAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal(addedRaw, &t.AddedUserIDs)
		_ = json.Unmarshal(formRaw, &t.FormData)
		out = append(out, t)
	}
	return out, rows.Err()
}

func (r *Repository) ClaimTicket(ctx context.Context, ticketID int, userID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE tickets SET claimed_by = $2 WHERE id = $1`, ticketID, userID)
	return err
}

func (r *Repository) UpdateTicketAddedUsers(ctx context.Context, ticketID int, users []string) error {
	raw, _ := json.Marshal(users)
	_, err := r.pool.Exec(ctx, `UPDATE tickets SET added_user_ids = $2::jsonb WHERE id = $1`, ticketID, raw)
	return err
}

func (r *Repository) CloseTicket(ctx context.Context, ticketID int, closedBy, reason string, closedAt time.Time) error {
	_, err := r.pool.Exec(ctx, `UPDATE tickets SET status = 'closed', closed_by = $2, close_reason = $3, closed_at = $4 WHERE id = $1`, ticketID, closedBy, reason, closedAt)
	return err
}

func (r *Repository) ReopenTicket(ctx context.Context, ticketID int) error {
	_, err := r.pool.Exec(ctx, `UPDATE tickets SET status = 'open', closed_by = NULL, close_reason = NULL, closed_at = NULL WHERE id = $1`, ticketID)
	return err
}

// --- Levels & Milestones ---

func (r *Repository) GetUserLevel(ctx context.Context, guildID, userID string) (*UserLevel, error) {
	var ul UserLevel
	err := r.pool.QueryRow(ctx, `
		SELECT guild_id, user_id, xp, level, reached_xp_at, updated_at
		FROM user_levels WHERE guild_id = $1 AND user_id = $2
	`, guildID, userID).Scan(&ul.GuildID, &ul.UserID, &ul.XP, &ul.Level, &ul.ReachedXPAt, &ul.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &ul, err
}

func (r *Repository) UpsertUserLevel(ctx context.Context, guildID, userID string, xp, level int, ts time.Time) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO user_levels (guild_id, user_id, xp, level, reached_xp_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $5)
		ON CONFLICT (guild_id, user_id) DO UPDATE SET xp = EXCLUDED.xp, level = EXCLUDED.level, reached_xp_at = EXCLUDED.reached_xp_at, updated_at = EXCLUDED.updated_at
	`, guildID, userID, xp, level, ts)
	return err
}

func (r *Repository) ListUserLevels(ctx context.Context, guildID string, limit int) ([]UserLevel, error) {
	query := `SELECT guild_id, user_id, xp, level, reached_xp_at, updated_at FROM user_levels WHERE guild_id = $1 ORDER BY xp DESC, reached_xp_at ASC, user_id ASC`
	var rows pgx.Rows
	var err error
	if limit > 0 {
		rows, err = r.pool.Query(ctx, query+" LIMIT $2", guildID, limit)
	} else {
		rows, err = r.pool.Query(ctx, query, guildID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]UserLevel, 0)
	for rows.Next() {
		var ul UserLevel
		if err := rows.Scan(&ul.GuildID, &ul.UserID, &ul.XP, &ul.Level, &ul.ReachedXPAt, &ul.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, ul)
	}
	return out, rows.Err()
}

func (r *Repository) ListLevelRoleRewards(ctx context.Context, guildID string) ([]LevelRoleReward, error) {
	rows, err := r.pool.Query(ctx, `SELECT id, guild_id, level, role_id FROM level_role_rewards WHERE guild_id = $1 ORDER BY level ASC`, guildID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]LevelRoleReward, 0)
	for rows.Next() {
		var m LevelRoleReward
		if err := rows.Scan(&m.ID, &m.GuildID, &m.Level, &m.RoleID); err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (r *Repository) UpsertLevelRoleReward(ctx context.Context, guildID string, level int, roleID string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO level_role_rewards (guild_id, level, role_id)
		VALUES ($1, $2, $3)
		ON CONFLICT (guild_id, level) DO UPDATE SET role_id = EXCLUDED.role_id
	`, guildID, level, roleID)
	return err
}

func (r *Repository) RemoveLevelRoleReward(ctx context.Context, guildID string, level int) (bool, error) {
	tag, err := r.pool.Exec(ctx, `DELETE FROM level_role_rewards WHERE guild_id = $1 AND level = $2`, guildID, level)
	return tag.RowsAffected() > 0, err
}

// --- Autoroles & TempRoles ---

func (r *Repository) ListAutoroles(ctx context.Context, guildID, kind string) ([]AutoroleConfig, error) {
	rows, err := r.pool.Query(ctx, `SELECT id, guild_id, role_id, kind, label, emoji, panel_message_id FROM autorole_configs WHERE guild_id = $1 AND kind = $2`, guildID, kind)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AutoroleConfig
	for rows.Next() {
		var a AutoroleConfig
		if err := rows.Scan(&a.ID, &a.GuildID, &a.RoleID, &a.Kind, &a.Label, &a.Emoji, &a.PanelMessageID); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func (r *Repository) AddAutorole(ctx context.Context, guildID, roleID, kind, label string, panelMsgID *string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO autorole_configs (guild_id, role_id, kind, label, panel_message_id)
		VALUES ($1, $2, $3, $4, $5)
	`, guildID, roleID, kind, label, panelMsgID)
	return err
}

func (r *Repository) RemoveAutorole(ctx context.Context, guildID, roleID, kind string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM autorole_configs WHERE guild_id = $1 AND role_id = $2 AND kind = $3`, guildID, roleID, kind)
	return err
}

func (r *Repository) AddTempRole(ctx context.Context, tr TempRole) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO temp_roles (guild_id, user_id, role_id, assigned_by, reason, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, tr.GuildID, tr.UserID, tr.RoleID, tr.AssignedBy, tr.Reason, tr.ExpiresAt)
	return err
}

func (r *Repository) RemoveTempRole(ctx context.Context, guildID, userID, roleID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM temp_roles WHERE guild_id = $1 AND user_id = $2 AND role_id = $3`, guildID, userID, roleID)
	return err
}

func (r *Repository) ListTempRoles(ctx context.Context, guildID, userID string) ([]TempRole, error) {
	var rows pgx.Rows
	var err error
	if userID != "" {
		rows, err = r.pool.Query(ctx, `SELECT id, guild_id, user_id, role_id, assigned_by, reason, expires_at, created_at FROM temp_roles WHERE guild_id = $1 AND user_id = $2 ORDER BY expires_at ASC LIMIT 25`, guildID, userID)
	} else {
		rows, err = r.pool.Query(ctx, `SELECT id, guild_id, user_id, role_id, assigned_by, reason, expires_at, created_at FROM temp_roles WHERE guild_id = $1 ORDER BY expires_at ASC LIMIT 25`, guildID)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []TempRole
	for rows.Next() {
		var tr TempRole
		if err := rows.Scan(&tr.ID, &tr.GuildID, &tr.UserID, &tr.RoleID, &tr.AssignedBy, &tr.Reason, &tr.ExpiresAt, &tr.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, tr)
	}
	return out, rows.Err()
}

func (r *Repository) ListExpiredTempRoles(ctx context.Context, now time.Time) ([]TempRole, error) {
	rows, err := r.pool.Query(ctx, `SELECT id, guild_id, user_id, role_id, assigned_by, reason, expires_at, created_at FROM temp_roles WHERE expires_at <= $1`, now)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []TempRole
	for rows.Next() {
		var tr TempRole
		if err := rows.Scan(&tr.ID, &tr.GuildID, &tr.UserID, &tr.RoleID, &tr.AssignedBy, &tr.Reason, &tr.ExpiresAt, &tr.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, tr)
	}
	return out, rows.Err()
}

func (r *Repository) DeleteTempRoleByID(ctx context.Context, id int) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM temp_roles WHERE id = $1`, id)
	return err
}

// --- Temp Voice Channels ---

func (r *Repository) InsertTempVoice(ctx context.Context, ch TempVoiceChannel) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO temp_voice_channels (channel_id, guild_id, owner_id, control_message_id)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (channel_id) DO NOTHING
	`, ch.ChannelID, ch.GuildID, ch.OwnerID, ch.ControlMessageID)
	return err
}

func (r *Repository) GetTempVoice(ctx context.Context, channelID string) (*TempVoiceChannel, error) {
	var ch TempVoiceChannel
	err := r.pool.QueryRow(ctx, `SELECT channel_id, guild_id, owner_id, control_message_id, created_at FROM temp_voice_channels WHERE channel_id = $1`, channelID).
		Scan(&ch.ChannelID, &ch.GuildID, &ch.OwnerID, &ch.ControlMessageID, &ch.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &ch, err
}

func (r *Repository) UpdateTempVoiceOwner(ctx context.Context, channelID, ownerID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE temp_voice_channels SET owner_id = $2 WHERE channel_id = $1`, channelID, ownerID)
	return err
}

func (r *Repository) DeleteTempVoice(ctx context.Context, channelID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM temp_voice_channels WHERE channel_id = $1`, channelID)
	return err
}

// --- Nori Responses & Channel Contexts ---

func (r *Repository) ListNoriResponses(ctx context.Context, guildID string, onlyEnabled bool) ([]NoriResponse, error) {
	query := `SELECT id, guild_id, category, trigger_keywords, channel_id, response_es, response_en, priority, enabled, updated_at FROM nori_responses WHERE guild_id = $1`
	if onlyEnabled {
		query += ` AND enabled = TRUE`
	}
	query += ` ORDER BY priority DESC, id ASC`
	rows, err := r.pool.Query(ctx, query, guildID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]NoriResponse, 0)
	for rows.Next() {
		var nr NoriResponse
		var kwRaw []byte
		if err := rows.Scan(&nr.ID, &nr.GuildID, &nr.Category, &kwRaw, &nr.ChannelID, &nr.ResponseES, &nr.ResponseEN, &nr.Priority, &nr.Enabled, &nr.UpdatedAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal(kwRaw, &nr.TriggerKeywords)
		out = append(out, nr)
	}
	return out, rows.Err()
}

func (r *Repository) CreateNoriResponse(ctx context.Context, nr NoriResponse) (*NoriResponse, error) {
	kwRaw, _ := json.Marshal(nr.TriggerKeywords)
	err := r.pool.QueryRow(ctx, `
		INSERT INTO nori_responses (guild_id, category, trigger_keywords, channel_id, response_es, response_en, priority, enabled, updated_at)
		VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8, NOW())
		RETURNING id, updated_at
	`, nr.GuildID, nr.Category, kwRaw, nr.ChannelID, nr.ResponseES, nr.ResponseEN, nr.Priority, nr.Enabled).Scan(&nr.ID, &nr.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &nr, nil
}

func (r *Repository) UpdateNoriResponse(ctx context.Context, guildID string, id int, patch map[string]any) (*NoriResponse, error) {
	cols := map[string]string{
		"category":        "category",
		"triggerKeywords": "trigger_keywords",
		"channelId":       "channel_id",
		"responseEs":      "response_es",
		"responseEn":      "response_en",
		"priority":        "priority",
		"enabled":         "enabled",
	}
	var sets []string
	args := []any{guildID, id}
	idx := 3
	for k, col := range cols {
		v, ok := patch[k]
		if !ok {
			continue
		}
		if k == "triggerKeywords" {
			raw, _ := json.Marshal(v)
			sets = append(sets, fmt.Sprintf("%s = $%d::jsonb", col, idx))
			args = append(args, raw)
		} else {
			sets = append(sets, fmt.Sprintf("%s = $%d", col, idx))
			args = append(args, v)
		}
		idx++
	}
	if len(sets) > 0 {
		sets = append(sets, "updated_at = NOW()")
		q := fmt.Sprintf("UPDATE nori_responses SET %s WHERE guild_id = $1 AND id = $2", strings.Join(sets, ", "))
		tag, err := r.pool.Exec(ctx, q, args...)
		if err != nil {
			return nil, err
		}
		if tag.RowsAffected() == 0 {
			return nil, nil
		}
	}
	list, err := r.ListNoriResponses(ctx, guildID, false)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].ID == id {
			return &list[i], nil
		}
	}
	return nil, nil
}

func (r *Repository) DeleteNoriResponse(ctx context.Context, guildID string, id int) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM nori_responses WHERE guild_id = $1 AND id = $2`, guildID, id)
	return err
}

func (r *Repository) ListChannelContexts(ctx context.Context, guildID string) ([]ChannelContext, error) {
	rows, err := r.pool.Query(ctx, `SELECT guild_id, channel_id, label, description, custom_rules, allow_auto_reply, updated_at FROM channel_contexts WHERE guild_id = $1 ORDER BY channel_id ASC`, guildID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ChannelContext, 0)
	for rows.Next() {
		var cc ChannelContext
		if err := rows.Scan(&cc.GuildID, &cc.ChannelID, &cc.Label, &cc.Description, &cc.CustomRules, &cc.AllowAutoReply, &cc.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, cc)
	}
	return out, rows.Err()
}

func (r *Repository) GetChannelContext(ctx context.Context, guildID, channelID string) (*ChannelContext, error) {
	var cc ChannelContext
	err := r.pool.QueryRow(ctx, `SELECT guild_id, channel_id, label, description, custom_rules, allow_auto_reply, updated_at FROM channel_contexts WHERE guild_id = $1 AND channel_id = $2`, guildID, channelID).
		Scan(&cc.GuildID, &cc.ChannelID, &cc.Label, &cc.Description, &cc.CustomRules, &cc.AllowAutoReply, &cc.UpdatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	return &cc, err
}

func (r *Repository) UpsertChannelContext(ctx context.Context, cc ChannelContext) (*ChannelContext, error) {
	err := r.pool.QueryRow(ctx, `
		INSERT INTO channel_contexts (guild_id, channel_id, label, description, custom_rules, allow_auto_reply, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, NOW())
		ON CONFLICT (guild_id, channel_id) DO UPDATE
		SET label = EXCLUDED.label, description = EXCLUDED.description, custom_rules = EXCLUDED.custom_rules, allow_auto_reply = EXCLUDED.allow_auto_reply, updated_at = NOW()
		RETURNING updated_at
	`, cc.GuildID, cc.ChannelID, cc.Label, cc.Description, cc.CustomRules, cc.AllowAutoReply).Scan(&cc.UpdatedAt)
	if err != nil {
		return nil, err
	}
	return &cc, nil
}

func (r *Repository) DeleteChannelContext(ctx context.Context, guildID, channelID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM channel_contexts WHERE guild_id = $1 AND channel_id = $2`, guildID, channelID)
	return err
}
