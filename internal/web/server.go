package web

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"math"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/assistant"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/automod"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/boost"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/levels"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/rules"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/tickets"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/welcome"
	"github.com/bwmarrin/discordgo"
)

//go:embed public/*
var publicFS embed.FS

type ChannelSummary struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Type int    `json:"type"`
}

type RoleSummary struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type GuildSummary struct {
	Name        string `json:"name"`
	MemberCount int    `json:"memberCount"`
	BoostCount  int    `json:"boostCount"`
	BoostTier   int    `json:"boostTier"`
}

type StatusSnapshot struct {
	Online        bool             `json:"online"`
	PingMs        int64            `json:"pingMs"`
	Memory        map[string]any   `json:"memory"`
	UptimeSeconds int64            `json:"uptimeSeconds"`
	Version       string           `json:"version"`
	Guild         *GuildSummary    `json:"guild"`
	Channels      []ChannelSummary `json:"channels"`
	Roles         []RoleSummary    `json:"roles"`
}

type LeaderboardRow struct {
	Rank     int    `json:"rank"`
	UserID   string `json:"userId"`
	Username string `json:"username"`
	Level    int    `json:"level"`
	XP       int    `json:"xp"`
}

// DashboardBackend decouples the HTTP server from live Discord/Postgres for clean unit testing.
type DashboardBackend interface {
	IsReady() bool
	StartedAt() time.Time
	GuildName(ctx context.Context) string
	IsAuthorizedUser(ctx context.Context, userID string) bool
	GetStatus(ctx context.Context) StatusSnapshot
	ListModules(ctx context.Context) ([]core.ModuleInfo, error)
	UpdateModule(ctx context.Context, key config.ModuleKey, enabled *bool, cfgPatch map[string]any) (*core.ModuleInfo, error)
	GetSettings(ctx context.Context) (*db.GuildSettings, error)
	UpdateSettings(ctx context.Context, patch map[string]any) (*db.GuildSettings, error)
	PublishRules(ctx context.Context, channelID, title, markdown string) (string, int, error)
	PublishTicketPanel(ctx context.Context, channelID string) error
	ListTickets(ctx context.Context) ([]db.TicketRecord, error)
	ListModerationCases(ctx context.Context) ([]db.ModerationCase, error)
	GetLeaderboard(ctx context.Context) ([]LeaderboardRow, error)
	ListLevelRoles(ctx context.Context) ([]db.LevelRoleReward, error)
	UpsertLevelRole(ctx context.Context, level int, roleID string) ([]db.LevelRoleReward, error)
	RemoveLevelRole(ctx context.Context, level int) ([]db.LevelRoleReward, error)
	ListWhitelist(ctx context.Context) ([]string, error)
	AddWhitelistDomain(ctx context.Context, domain, addedBy string) ([]string, error)
	RemoveWhitelistDomain(ctx context.Context, domain string) ([]string, error)
	ListNoriResponses(ctx context.Context) ([]db.NoriResponse, error)
	CreateNoriResponse(ctx context.Context, nr db.NoriResponse) (*db.NoriResponse, error)
	UpdateNoriResponse(ctx context.Context, id int, patch map[string]any) (*db.NoriResponse, error)
	DeleteNoriResponse(ctx context.Context, id int) error
	ListChannelContexts(ctx context.Context) ([]db.ChannelContext, error)
	UpsertChannelContext(ctx context.Context, cc db.ChannelContext) (*db.ChannelContext, error)
	DeleteChannelContext(ctx context.Context, channelID string) error
	SimulateNori(ctx context.Context, text, channelID string) assistant.ReplyResult
	SendCardTest(ctx context.Context, kind string, user *SessionUser) (string, error)
}

type Server struct {
	env     *config.EnvConfig
	backend DashboardBackend
	handler http.Handler
}

func NewServer(env *config.EnvConfig, backend DashboardBackend) *Server {
	s := &Server{env: env, backend: backend}
	s.handler = s.buildHandler()
	return s
}

func (s *Server) Handler() http.Handler {
	return s.handler
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func decodeJSON(w http.ResponseWriter, r *http.Request, maxBytes int64, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	dec := json.NewDecoder(r.Body)
	if err := dec.Decode(dst); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "JSON inválido: " + err.Error()})
		return false
	}
	return true
}

func withRecovery(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if rec := recover(); rec != nil {
				core.LogError("web", "Panic recuperado en %s %s: %v", r.Method, r.URL.Path, rec)
				writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "Error interno del servidor."})
			}
		}()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "same-origin")
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAdmin(next func(http.ResponseWriter, *http.Request, *SessionUser)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		u := s.readSession(r)
		if u == nil {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "No autenticado. Inicia sesión con Discord."})
			return
		}
		if !s.backend.IsAuthorizedUser(r.Context(), u.ID) {
			writeJSON(w, http.StatusForbidden, map[string]any{"error": "Sin permisos. Requiere ser Dueño o tener el rol Admin."})
			return
		}
		next(w, r, u)
	}
}

func (s *Server) buildHandler() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		uptime := int64(time.Since(s.backend.StartedAt()).Seconds())
		if uptime < 0 {
			uptime = 0
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":            true,
			"botReady":      s.backend.IsReady(),
			"version":       config.BotVersion,
			"uptimeSeconds": uptime,
		})
	})

	// OAuth2
	mux.HandleFunc("GET /auth/login", s.handleAuthLogin)
	mux.HandleFunc("GET /auth/callback", s.handleAuthCallback)
	mux.HandleFunc("POST /auth/logout", s.handleAuthLogout)

	// Session check
	mux.HandleFunc("GET /api/me", func(w http.ResponseWriter, r *http.Request) {
		u := s.readSession(r)
		if u == nil {
			writeJSON(w, http.StatusOK, map[string]any{"authenticated": false, "authorized": false})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"authenticated": true,
			"authorized":    s.backend.IsAuthorizedUser(r.Context(), u.ID),
			"user":          u,
			"guildName":     s.backend.GuildName(r.Context()),
		})
	})

	// Status
	mux.HandleFunc("GET /api/status", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		writeJSON(w, http.StatusOK, s.backend.GetStatus(r.Context()))
	}))

	// Modules
	mux.HandleFunc("GET /api/modules", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		list, err := s.backend.ListModules(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"modules": list})
	}))

	mux.HandleFunc("PATCH /api/modules/{key}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		key := config.ModuleKey(r.PathValue("key"))
		var body struct {
			Enabled *bool          `json:"enabled"`
			Config  map[string]any `json:"config"`
		}
		if !decodeJSON(w, r, 128_000, &body) {
			return
		}
		if body.Enabled != nil && !*body.Enabled && config.AlwaysActiveModules[key] {
			writeJSON(w, http.StatusBadRequest, map[string]any{
				"error": fmt.Sprintf("El módulo '%s' siempre debe estar activo y no puede desactivarse.", key),
			})
			return
		}
		info, err := s.backend.UpdateModule(r.Context(), key, body.Enabled, body.Config)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"module": info})
	}))

	// Settings
	mux.HandleFunc("GET /api/settings", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		settings, err := s.backend.GetSettings(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"settings": settings})
	}))

	mux.HandleFunc("PUT /api/settings", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var patch map[string]any
		if !decodeJSON(w, r, 1_500_000, &patch) {
			return
		}
		// Normalize empty string IDs to nil so Postgres nullable ID columns remain clean
		nullableKeys := []string{
			"adminRoleId", "ticketRoleId", "generalLogChannelId", "ticketLogChannelId",
			"welcomeChannelId", "boostChannelId", "rulesChannelId", "levelUpChannelId",
			"ticketCategoryId", "jtcChannelId", "jtcCategoryId",
		}
		for _, k := range nullableKeys {
			if raw, ok := patch[k]; ok {
				if str, ok := raw.(string); ok && strings.TrimSpace(str) == "" {
					patch[k] = nil
				}
			}
		}
		settings, err := s.backend.UpdateSettings(r.Context(), patch)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"settings": settings})
	}))

	// Rules (manual publish only)
	mux.HandleFunc("POST /api/rules/publish", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var body struct {
			ChannelID string `json:"channelId"`
			Title     string `json:"title"`
			Markdown  string `json:"markdown"`
		}
		if !decodeJSON(w, r, 256_000, &body) {
			return
		}
		chID, count, err := s.backend.PublishRules(r.Context(), body.ChannelID, body.Title, body.Markdown)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "channelId": chID, "embedCount": count})
	}))

	// Tickets
	mux.HandleFunc("POST /api/tickets/panel", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var body struct {
			ChannelID string `json:"channelId"`
		}
		if !decodeJSON(w, r, 16_000, &body) {
			return
		}
		if strings.TrimSpace(body.ChannelID) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Selecciona un canal destino."})
			return
		}
		if err := s.backend.PublishTicketPanel(r.Context(), strings.TrimSpace(body.ChannelID)); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "channelId": body.ChannelID})
	}))

	mux.HandleFunc("GET /api/tickets", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		list, err := s.backend.ListTickets(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		openCount := 0
		for _, t := range list {
			if t.Status == "open" {
				openCount++
			}
		}
		writeJSON(w, http.StatusOK, map[string]any{"openCount": openCount, "tickets": list})
	}))

	// Moderation
	mux.HandleFunc("GET /api/moderation/cases", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		cases, err := s.backend.ListModerationCases(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"cases": cases})
	}))

	// Levels & Leaderboard
	mux.HandleFunc("GET /api/levels/leaderboard", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		lb, err := s.backend.GetLeaderboard(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"leaderboard": lb})
	}))

	mux.HandleFunc("GET /api/levels/roles", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		rewards, err := s.backend.ListLevelRoles(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"rewards": rewards})
	}))

	mux.HandleFunc("PUT /api/levels/roles", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var body struct {
			Level  int    `json:"level"`
			RoleID string `json:"roleId"`
		}
		if !decodeJSON(w, r, 16_000, &body) {
			return
		}
		if body.Level < 1 || strings.TrimSpace(body.RoleID) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Nivel (>= 1) y roleId son obligatorios."})
			return
		}
		rewards, err := s.backend.UpsertLevelRole(r.Context(), body.Level, strings.TrimSpace(body.RoleID))
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"rewards": rewards})
	}))

	mux.HandleFunc("DELETE /api/levels/roles/{level}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		lvl, err := strconv.Atoi(r.PathValue("level"))
		if err != nil || lvl < 1 {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Nivel inválido."})
			return
		}
		rewards, err := s.backend.RemoveLevelRole(r.Context(), lvl)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"rewards": rewards})
	}))

	// Automod Whitelist
	mux.HandleFunc("GET /api/automod/whitelist", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		domains, err := s.backend.ListWhitelist(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"domains": domains})
	}))

	mux.HandleFunc("POST /api/automod/whitelist", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, u *SessionUser) {
		var body struct {
			Domain string `json:"domain"`
		}
		if !decodeJSON(w, r, 16_000, &body) {
			return
		}
		norm := automod.NormalizeDomain(body.Domain)
		if norm == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Dominio inválido."})
			return
		}
		domains, err := s.backend.AddWhitelistDomain(r.Context(), norm, u.ID)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"domains": domains})
	}))

	mux.HandleFunc("DELETE /api/automod/whitelist/{domain}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		norm := automod.NormalizeDomain(r.PathValue("domain"))
		if norm == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Dominio inválido."})
			return
		}
		domains, err := s.backend.RemoveWhitelistDomain(r.Context(), norm)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"domains": domains})
	}))

	// Nori Responses & Contexts & Simulator
	mux.HandleFunc("GET /api/nori/responses", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		list, err := s.backend.ListNoriResponses(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"responses": list})
	}))

	mux.HandleFunc("POST /api/nori/responses", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var body db.NoriResponse
		if !decodeJSON(w, r, 64_000, &body) {
			return
		}
		if strings.TrimSpace(body.ResponseES) == "" || strings.TrimSpace(body.ResponseEN) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Debes incluir respuesta en español e inglés."})
			return
		}
		if body.Category == "" {
			body.Category = "general"
		}
		created, err := s.backend.CreateNoriResponse(r.Context(), body)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"response": created})
	}))

	mux.HandleFunc("PATCH /api/nori/responses/{id}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		id, err := strconv.Atoi(r.PathValue("id"))
		if err != nil || id < 1 {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "ID inválido."})
			return
		}
		var patch map[string]any
		if !decodeJSON(w, r, 64_000, &patch) {
			return
		}
		updated, err := s.backend.UpdateNoriResponse(r.Context(), id, patch)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		if updated == nil {
			writeJSON(w, http.StatusNotFound, map[string]any{"error": "Respuesta no encontrada."})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"response": updated})
	}))

	mux.HandleFunc("DELETE /api/nori/responses/{id}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		id, err := strconv.Atoi(r.PathValue("id"))
		if err != nil || id < 1 {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "ID inválido."})
			return
		}
		if err := s.backend.DeleteNoriResponse(r.Context(), id); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	}))

	mux.HandleFunc("GET /api/nori/contexts", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		list, err := s.backend.ListChannelContexts(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"contexts": list})
	}))

	mux.HandleFunc("PUT /api/nori/contexts/{channelId}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		chID := strings.TrimSpace(r.PathValue("channelId"))
		if chID == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "channelId obligatorio."})
			return
		}
		var body db.ChannelContext
		if !decodeJSON(w, r, 64_000, &body) {
			return
		}
		body.ChannelID = chID
		saved, err := s.backend.UpsertChannelContext(r.Context(), body)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"context": saved})
	}))

	mux.HandleFunc("DELETE /api/nori/contexts/{channelId}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		if err := s.backend.DeleteChannelContext(r.Context(), r.PathValue("channelId")); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	}))

	mux.HandleFunc("POST /api/nori/simulate", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		var body struct {
			Text      string `json:"text"`
			ChannelID string `json:"channelId"`
		}
		if !decodeJSON(w, r, 16_000, &body) {
			return
		}
		if strings.TrimSpace(body.Text) == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Escribe un mensaje para simular."})
			return
		}
		res := s.backend.SimulateNori(r.Context(), body.Text, body.ChannelID)
		writeJSON(w, http.StatusOK, res)
	}))

	// Custom PNG Cards (Welcome & Boost)
	mux.HandleFunc("GET /api/cards/{kind}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		kind := r.PathValue("kind")
		if kind != "welcome" && kind != "boost" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Tipo de tarjeta inválido."})
			return
		}
		settings, err := s.backend.GetSettings(r.Context())
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		var cfg core.ImageCardConfig
		if kind == "welcome" {
			cfg = welcome.ParseCardConfig(settings.WelcomeCardConfig, core.DefaultWelcomeCardConfig())
		} else {
			cfg = welcome.ParseCardConfig(settings.BoostCardConfig, core.DefaultBoostCardConfig())
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"config":  cfg,
			"fonts":   core.CardFontOptions,
			"presets": core.CardPresets,
			"layouts": core.CardLayoutPresets,
		})
	}))

	mux.HandleFunc("PUT /api/cards/{kind}", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, _ *SessionUser) {
		kind := r.PathValue("kind")
		if kind != "welcome" && kind != "boost" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Tipo de tarjeta inválido."})
			return
		}
		var incoming core.ImageCardConfig
		if !decodeJSON(w, r, 1_500_000, &incoming) {
			return
		}
		def := core.DefaultWelcomeCardConfig()
		field := "welcomeCardConfig"
		if kind == "boost" {
			def = core.DefaultBoostCardConfig()
			field = "boostCardConfig"
		}
		merged := core.MergeCardConfig(def, &incoming)
		if _, err := s.backend.UpdateSettings(r.Context(), map[string]any{field: merged}); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"config": merged})
	}))

	mux.HandleFunc("POST /api/cards/{kind}/preview", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, u *SessionUser) {
		kind := r.PathValue("kind")
		if kind != "welcome" && kind != "boost" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Tipo de tarjeta inválido."})
			return
		}
		var incoming core.ImageCardConfig
		if !decodeJSON(w, r, 1_500_000, &incoming) {
			return
		}
		def := core.DefaultWelcomeCardConfig()
		if kind == "boost" {
			def = core.DefaultBoostCardConfig()
		}
		merged := core.MergeCardConfig(def, &incoming)
		display := u.GlobalName
		if display == "" {
			display = u.Username
		}
		avatarURL := ""
		if u.ID != "" && u.Avatar != "" {
			avatarURL = fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.png?size=256", u.ID, u.Avatar)
		}
		pngBytes, err := core.RenderCustomCardPNG(merged, core.CardTemplateVars{
			User:        display,
			Username:    u.Username,
			DisplayName: display,
			Server:      s.backend.GuildName(r.Context()),
			MemberCount: 128,
			BoostCount:  14,
			BoostTier:   3,
			AvatarURL:   avatarURL,
		})
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": err.Error()})
			return
		}
		w.Header().Set("Content-Type", "image/png")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(pngBytes)
	}))

	mux.HandleFunc("POST /api/cards/{kind}/test", s.requireAdmin(func(w http.ResponseWriter, r *http.Request, u *SessionUser) {
		kind := r.PathValue("kind")
		if kind != "welcome" && kind != "boost" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "Tipo de tarjeta inválido."})
			return
		}
		chID, err := s.backend.SendCardTest(r.Context(), kind, u)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "channelId": chID})
	}))

	// Embedded Static Dashboard
	subFS, err := fs.Sub(publicFS, "public")
	if err != nil {
		panic(err)
	}
	fileServer := http.FileServer(http.FS(subFS))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") {
			writeJSON(w, http.StatusNotFound, map[string]any{"error": "Ruta API no encontrada."})
			return
		}
		fileServer.ServeHTTP(w, r)
	}))

	return withRecovery(mux)
}

// --- Live app.Context implementation of DashboardBackend ---

type AppBackend struct {
	App *app.Context
}

func (b *AppBackend) IsReady() bool        { return b.App.IsReady() }
func (b *AppBackend) StartedAt() time.Time { return b.App.StartedAt }

func (b *AppBackend) GuildName(_ context.Context) string {
	if b.App.Session != nil {
		if g, err := b.App.Session.State.Guild(b.App.Env.DiscordGuildID); err == nil && g != nil {
			return g.Name
		}
	}
	return "TFLives"
}

func (b *AppBackend) IsAuthorizedUser(ctx context.Context, userID string) bool {
	if b.App.Session == nil {
		return false
	}
	gid := b.App.Env.DiscordGuildID
	member, err := b.App.Session.State.Member(gid, userID)
	if err != nil || member == nil {
		member, err = b.App.Session.GuildMember(gid, userID)
		if err != nil || member == nil {
			return false
		}
	}
	return b.App.IsGuildAdmin(ctx, gid, member)
}

func (b *AppBackend) GetStatus(_ context.Context) StatusSnapshot {
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	rssMB := math.Round((float64(mem.Sys)/(1024*1024))*10) / 10
	heapMB := math.Round((float64(mem.HeapAlloc)/(1024*1024))*10) / 10
	uptime := int64(time.Since(b.App.StartedAt).Seconds())
	if uptime < 0 {
		uptime = 0
	}

	snap := StatusSnapshot{
		Online: b.App.IsReady(),
		PingMs: -1,
		Memory: map[string]any{
			"rssMb":      rssMB,
			"heapUsedMb": heapMB,
		},
		UptimeSeconds: uptime,
		Version:       config.BotVersion,
		Channels:      make([]ChannelSummary, 0),
		Roles:         make([]RoleSummary, 0),
	}
	if b.App.Session != nil {
		snap.PingMs = b.App.Session.HeartbeatLatency().Milliseconds()
		if g, err := b.App.Session.State.Guild(b.App.Env.DiscordGuildID); err == nil && g != nil {
			snap.Guild = &GuildSummary{
				Name:        g.Name,
				MemberCount: g.MemberCount,
				BoostCount:  g.PremiumSubscriptionCount,
				BoostTier:   int(g.PremiumTier),
			}
			for _, ch := range g.Channels {
				snap.Channels = append(snap.Channels, ChannelSummary{
					ID:   ch.ID,
					Name: ch.Name,
					Type: int(ch.Type),
				})
			}
			for _, r := range g.Roles {
				if r.Name == "@everyone" {
					continue
				}
				snap.Roles = append(snap.Roles, RoleSummary{ID: r.ID, Name: r.Name})
			}
		}
	}
	return snap
}

func (b *AppBackend) ListModules(ctx context.Context) ([]core.ModuleInfo, error) {
	return b.App.Modules.ListForGuild(ctx, b.App.Env.DiscordGuildID)
}

func (b *AppBackend) UpdateModule(ctx context.Context, key config.ModuleKey, enabled *bool, cfgPatch map[string]any) (*core.ModuleInfo, error) {
	gid := b.App.Env.DiscordGuildID
	def, ok := b.App.Modules.GetDefinition(key)
	if !ok {
		return nil, fmt.Errorf("módulo desconocido: %s", key)
	}
	if enabled != nil {
		if _, _, err := b.App.Modules.SetEnabled(ctx, gid, key, *enabled); err != nil {
			return nil, err
		}
	}
	if cfgPatch != nil {
		if _, _, err := b.App.Modules.UpdateConfig(ctx, gid, key, cfgPatch); err != nil {
			return nil, err
		}
	}
	list, err := b.App.Modules.ListForGuild(ctx, gid)
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].Key == def.Key {
			return &list[i], nil
		}
	}
	return nil, fmt.Errorf("no se encontró el módulo actualizado")
}

func (b *AppBackend) GetSettings(ctx context.Context) (*db.GuildSettings, error) {
	return b.App.Repo.GetSettings(ctx, b.App.Env.DiscordGuildID)
}

func (b *AppBackend) UpdateSettings(ctx context.Context, patch map[string]any) (*db.GuildSettings, error) {
	return b.App.Repo.UpdateSettingsPatch(ctx, b.App.Env.DiscordGuildID, patch)
}

func (b *AppBackend) PublishRules(ctx context.Context, channelID, title, markdown string) (string, int, error) {
	gid := b.App.Env.DiscordGuildID
	patch := map[string]any{}
	if strings.TrimSpace(channelID) != "" {
		patch["rulesChannelId"] = strings.TrimSpace(channelID)
	}
	if strings.TrimSpace(title) != "" {
		patch["rulesTitle"] = title
	}
	if strings.TrimSpace(markdown) != "" {
		patch["rulesMarkdown"] = markdown
	}
	if len(patch) > 0 {
		if _, err := b.App.Repo.UpdateSettingsPatch(ctx, gid, patch); err != nil {
			return "", 0, err
		}
	}
	return rules.PublishRulesToChannel(ctx, b.App, gid, strings.TrimSpace(channelID))
}

func (b *AppBackend) PublishTicketPanel(ctx context.Context, channelID string) error {
	return tickets.PublishTicketPanelToChannel(ctx, b.App, b.App.Env.DiscordGuildID, channelID)
}

func (b *AppBackend) ListTickets(ctx context.Context) ([]db.TicketRecord, error) {
	return b.App.Repo.ListTickets(ctx, b.App.Env.DiscordGuildID, 50)
}

func (b *AppBackend) ListModerationCases(ctx context.Context) ([]db.ModerationCase, error) {
	return b.App.Repo.ListModerationCases(ctx, b.App.Env.DiscordGuildID, 50)
}

func (b *AppBackend) GetLeaderboard(ctx context.Context) ([]LeaderboardRow, error) {
	gid := b.App.Env.DiscordGuildID
	rows, err := b.App.Repo.ListUserLevels(ctx, gid, 50)
	if err != nil {
		return nil, err
	}
	entries := make([]levels.LeaderboardEntry, 0, len(rows))
	for _, r := range rows {
		entries = append(entries, levels.LeaderboardEntry{
			UserID:      r.UserID,
			XP:          r.XP,
			Level:       r.Level,
			ReachedXPAt: r.ReachedXPAt,
		})
	}
	top := levels.SortLeaderboardTop10(entries)
	out := make([]LeaderboardRow, 0, len(top))
	for _, t := range top {
		name := t.UserID
		if b.App.Session != nil {
			if m, err := b.App.Session.State.Member(gid, t.UserID); err == nil && m != nil && m.User != nil {
				if m.Nick != "" {
					name = m.Nick
				} else if m.User.GlobalName != "" {
					name = m.User.GlobalName
				} else {
					name = m.User.Username
				}
			}
		}
		out = append(out, LeaderboardRow{
			Rank:     t.Rank,
			UserID:   t.UserID,
			Username: name,
			Level:    t.Level,
			XP:       t.XP,
		})
	}
	return out, nil
}

func (b *AppBackend) ListLevelRoles(ctx context.Context) ([]db.LevelRoleReward, error) {
	return b.App.Repo.ListLevelRoleRewards(ctx, b.App.Env.DiscordGuildID)
}

func (b *AppBackend) UpsertLevelRole(ctx context.Context, level int, roleID string) ([]db.LevelRoleReward, error) {
	gid := b.App.Env.DiscordGuildID
	if err := b.App.Repo.UpsertLevelRoleReward(ctx, gid, level, roleID); err != nil {
		return nil, err
	}
	return b.App.Repo.ListLevelRoleRewards(ctx, gid)
}

func (b *AppBackend) RemoveLevelRole(ctx context.Context, level int) ([]db.LevelRoleReward, error) {
	gid := b.App.Env.DiscordGuildID
	_, err := b.App.Repo.RemoveLevelRoleReward(ctx, gid, level)
	if err != nil {
		return nil, err
	}
	return b.App.Repo.ListLevelRoleRewards(ctx, gid)
}

func (b *AppBackend) ListWhitelist(ctx context.Context) ([]string, error) {
	return b.App.Repo.ListWhitelistDomains(ctx, b.App.Env.DiscordGuildID)
}

func (b *AppBackend) AddWhitelistDomain(ctx context.Context, domain, addedBy string) ([]string, error) {
	gid := b.App.Env.DiscordGuildID
	if err := b.App.Repo.AddWhitelistDomain(ctx, gid, domain, addedBy); err != nil {
		return nil, err
	}
	return b.App.Repo.ListWhitelistDomains(ctx, gid)
}

func (b *AppBackend) RemoveWhitelistDomain(ctx context.Context, domain string) ([]string, error) {
	gid := b.App.Env.DiscordGuildID
	_, err := b.App.Repo.RemoveWhitelistDomain(ctx, gid, domain)
	if err != nil {
		return nil, err
	}
	return b.App.Repo.ListWhitelistDomains(ctx, gid)
}

func (b *AppBackend) ListNoriResponses(ctx context.Context) ([]db.NoriResponse, error) {
	return b.App.Repo.ListNoriResponses(ctx, b.App.Env.DiscordGuildID, false)
}

func (b *AppBackend) CreateNoriResponse(ctx context.Context, nr db.NoriResponse) (*db.NoriResponse, error) {
	nr.GuildID = b.App.Env.DiscordGuildID
	return b.App.Repo.CreateNoriResponse(ctx, nr)
}

func (b *AppBackend) UpdateNoriResponse(ctx context.Context, id int, patch map[string]any) (*db.NoriResponse, error) {
	return b.App.Repo.UpdateNoriResponse(ctx, b.App.Env.DiscordGuildID, id, patch)
}

func (b *AppBackend) DeleteNoriResponse(ctx context.Context, id int) error {
	return b.App.Repo.DeleteNoriResponse(ctx, b.App.Env.DiscordGuildID, id)
}

func (b *AppBackend) ListChannelContexts(ctx context.Context) ([]db.ChannelContext, error) {
	return b.App.Repo.ListChannelContexts(ctx, b.App.Env.DiscordGuildID)
}

func (b *AppBackend) UpsertChannelContext(ctx context.Context, cc db.ChannelContext) (*db.ChannelContext, error) {
	cc.GuildID = b.App.Env.DiscordGuildID
	return b.App.Repo.UpsertChannelContext(ctx, cc)
}

func (b *AppBackend) DeleteChannelContext(ctx context.Context, channelID string) error {
	return b.App.Repo.DeleteChannelContext(ctx, b.App.Env.DiscordGuildID, channelID)
}

func (b *AppBackend) SimulateNori(ctx context.Context, text, channelID string) assistant.ReplyResult {
	gid := b.App.Env.DiscordGuildID
	rows, _ := b.App.Repo.ListNoriResponses(ctx, gid, true)
	var chCtx *db.ChannelContext
	if channelID != "" && channelID != "simulator" {
		chCtx, _ = b.App.Repo.GetChannelContext(ctx, gid, channelID)
	}
	settings, _ := b.App.Repo.GetSettings(ctx, gid)
	defLang := "es"
	if settings != nil && settings.DefaultLanguage == "en" {
		defLang = "en"
	}
	var stats *assistant.GuildStatsSnapshot
	if b.App.Session != nil {
		if g, err := b.App.Session.State.Guild(gid); err == nil && g != nil {
			stats = &assistant.GuildStatsSnapshot{
				GuildName:   g.Name,
				MemberCount: g.MemberCount,
				BoostCount:  g.PremiumSubscriptionCount,
				BoostTier:   int(g.PremiumTier),
			}
		}
	}
	return assistant.GenerateReply(ctx, assistant.GenerateInput{
		Text:           text,
		ChannelID:      channelID,
		DefaultLang:    defLang,
		Responses:      assistant.ConvertResponses(rows),
		ChannelContext: assistant.ConvertContext(chCtx),
		GuildStats:     stats,
		AIProvider:     assistant.NewIAProvider(b.App.Env),
	})
}

func (b *AppBackend) SendCardTest(ctx context.Context, kind string, u *SessionUser) (string, error) {
	gid := b.App.Env.DiscordGuildID
	member, err := b.App.Session.GuildMember(gid, u.ID)
	if err != nil || member == nil {
		member = &discordgo.Member{
			GuildID: gid,
			User: &discordgo.User{
				ID:         u.ID,
				Username:   u.Username,
				GlobalName: u.GlobalName,
				Avatar:     u.Avatar,
			},
		}
	}
	member.GuildID = gid
	if kind == "welcome" {
		return welcome.SendWelcomeCard(ctx, b.App, member, "")
	}
	return boost.SendBoostCard(ctx, b.App, member, "")
}
