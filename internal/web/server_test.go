package web

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/assistant"
)

type fakeBackend struct {
	started time.Time
	adminID string
}

func (f *fakeBackend) IsReady() bool                                 { return true }
func (f *fakeBackend) StartedAt() time.Time                          { return f.started }
func (f *fakeBackend) GuildName(_ context.Context) string            { return "TFLives Test" }
func (f *fakeBackend) IsAuthorizedUser(_ context.Context, id string) bool { return id == f.adminID }
func (f *fakeBackend) GetStatus(_ context.Context) StatusSnapshot {
	return StatusSnapshot{Online: true, PingMs: 42, Version: config.BotVersion, Memory: map[string]any{"rssMb": 18.5, "heapUsedMb": 6.2}}
}
func (f *fakeBackend) ListModules(_ context.Context) ([]core.ModuleInfo, error) {
	return []core.ModuleInfo{
		{Key: config.ModuleRules, Name: "Reglas", Enabled: true, AlwaysActive: true},
		{Key: config.ModuleMusic, Name: "Música", Enabled: false, AlwaysActive: false},
	}, nil
}
func (f *fakeBackend) UpdateModule(_ context.Context, key config.ModuleKey, enabled *bool, _ map[string]any) (*core.ModuleInfo, error) {
	en := true
	if enabled != nil {
		en = *enabled
	}
	return &core.ModuleInfo{Key: key, Enabled: en}, nil
}
func (f *fakeBackend) GetSettings(_ context.Context) (*db.GuildSettings, error) {
	return &db.GuildSettings{GuildID: "1", DefaultLanguage: "es", RulesTitle: config.DefaultRulesTitle, RulesMarkdown: config.DefaultRulesMarkdown}, nil
}
func (f *fakeBackend) UpdateSettings(_ context.Context, _ map[string]any) (*db.GuildSettings, error) {
	return f.GetSettings(context.Background())
}
func (f *fakeBackend) PublishRules(_ context.Context, ch, _, _ string) (string, int, error) {
	return ch, 1, nil
}
func (f *fakeBackend) PublishTicketPanel(_ context.Context, _ string) error { return nil }
func (f *fakeBackend) ListTickets(_ context.Context) ([]db.TicketRecord, error) {
	return []db.TicketRecord{}, nil
}
func (f *fakeBackend) ListModerationCases(_ context.Context) ([]db.ModerationCase, error) {
	return []db.ModerationCase{}, nil
}
func (f *fakeBackend) GetLeaderboard(_ context.Context) ([]LeaderboardRow, error) {
	return []LeaderboardRow{}, nil
}
func (f *fakeBackend) ListLevelRoles(_ context.Context) ([]db.LevelRoleReward, error) {
	return []db.LevelRoleReward{}, nil
}
func (f *fakeBackend) UpsertLevelRole(_ context.Context, _ int, _ string) ([]db.LevelRoleReward, error) {
	return []db.LevelRoleReward{}, nil
}
func (f *fakeBackend) RemoveLevelRole(_ context.Context, _ int) ([]db.LevelRoleReward, error) {
	return []db.LevelRoleReward{}, nil
}
func (f *fakeBackend) ListWhitelist(_ context.Context) ([]string, error) {
	return []string{"modrinth.com"}, nil
}
func (f *fakeBackend) AddWhitelistDomain(_ context.Context, d, _ string) ([]string, error) {
	return []string{"modrinth.com", d}, nil
}
func (f *fakeBackend) RemoveWhitelistDomain(_ context.Context, _ string) ([]string, error) {
	return []string{}, nil
}
func (f *fakeBackend) ListNoriResponses(_ context.Context) ([]db.NoriResponse, error) {
	return []db.NoriResponse{}, nil
}
func (f *fakeBackend) CreateNoriResponse(_ context.Context, nr db.NoriResponse) (*db.NoriResponse, error) {
	nr.ID = 1
	return &nr, nil
}
func (f *fakeBackend) UpdateNoriResponse(_ context.Context, _ int, _ map[string]any) (*db.NoriResponse, error) {
	return nil, nil
}
func (f *fakeBackend) DeleteNoriResponse(_ context.Context, _ int) error { return nil }
func (f *fakeBackend) ListChannelContexts(_ context.Context) ([]db.ChannelContext, error) {
	return []db.ChannelContext{}, nil
}
func (f *fakeBackend) UpsertChannelContext(_ context.Context, cc db.ChannelContext) (*db.ChannelContext, error) {
	return &cc, nil
}
func (f *fakeBackend) DeleteChannelContext(_ context.Context, _ string) error { return nil }
func (f *fakeBackend) SimulateNori(_ context.Context, text, ch string) assistant.ReplyResult {
	return assistant.GenerateReply(context.Background(), assistant.GenerateInput{Text: text, ChannelID: ch, DefaultLang: "es"})
}
func (f *fakeBackend) SendCardTest(_ context.Context, _ string, _ *SessionUser) (string, error) {
	return "123", nil
}

func testServer() *Server {
	env := &config.EnvConfig{
		DiscordClientID:     "123456789012345678",
		DiscordClientSecret: "secret-secret",
		DiscordGuildID:      "987654321098765432",
		DashboardURL:        "https://nori.tflives.com",
		SessionSecret:       "test-session-secret-key-1234567890",
		Port:                3000,
	}
	return NewServer(env, &fakeBackend{started: time.Now().Add(-10 * time.Second), adminID: "admin-1"})
}

func TestWebServer_HealthStaticAndAuthGuards(t *testing.T) {
	srv := testServer()
	h := srv.Handler()

	// 1. /health returns 200 JSON
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/health", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"ok":true`) {
		t.Fatalf("/health failed: code=%d body=%s", rec.Code, rec.Body.String())
	}

	// 2. Embedded index.html serves v3 Go Dashboard
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "Nori v3 Go Dashboard") {
		t.Fatalf("/ failed: code=%d", rec.Code)
	}

	// 3. OAuth2 login redirects to Discord with exact Redirect URI
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/auth/login", nil))
	loc := rec.Header().Get("Location")
	if rec.Code != http.StatusFound || !strings.Contains(loc, "https%3A%2F%2Fnori.tflives.com%2Fauth%2Fcallback") {
		t.Fatalf("unexpected OAuth redirect: code=%d loc=%s", rec.Code, loc)
	}

	// 4. Protected route without session -> 401
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/status", nil))
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}

	// 5. Tampered cookie -> 401
	req := httptest.NewRequest(http.MethodGet, "/api/status", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: "tampered.token"})
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for tampered cookie, got %d", rec.Code)
	}

	// 6. Expired cookie -> 401
	expired := CreateSessionCookieValue(SessionUser{ID: "admin-1", Username: "admin", Exp: time.Now().Add(-time.Hour).Unix()}, srv.env.SessionSecret, time.Now())
	req = httptest.NewRequest(http.MethodGet, "/api/status", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: expired})
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for expired cookie, got %d", rec.Code)
	}

	// 7. Authenticated non-admin -> 403
	nonAdmin := CreateSessionCookieValue(SessionUser{ID: "regular-user", Username: "bob"}, srv.env.SessionSecret, time.Now())
	req = httptest.NewRequest(http.MethodGet, "/api/status", nil)
	req.AddCookie(&http.Cookie{Name: sessionCookieName, Value: nonAdmin})
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for non-admin, got %d", rec.Code)
	}
}

func TestWebServer_AdminRoutesAndAlwaysActiveLock(t *testing.T) {
	srv := testServer()
	h := srv.Handler()
	cookie := &http.Cookie{
		Name:  sessionCookieName,
		Value: CreateSessionCookieValue(SessionUser{ID: "admin-1", Username: "owner"}, srv.env.SessionSecret, time.Now()),
	}

	// 1. Disabling always-active modules returns 400
	for _, key := range []string{"rules", "welcome"} {
		req := httptest.NewRequest(http.MethodPatch, "/api/modules/"+key, bytes.NewBufferString(`{"enabled":false}`))
		req.AddCookie(cookie)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest {
			t.Fatalf("disabling always-active %s must return 400, got %d (%s)", key, rec.Code, rec.Body.String())
		}
	}

	// 2. PNG preview endpoint returns valid PNG bytes
	cfgJSON, _ := json.Marshal(core.DefaultWelcomeCardConfig())
	req := httptest.NewRequest(http.MethodPost, "/api/cards/welcome/preview", bytes.NewReader(cfgJSON))
	req.AddCookie(cookie)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "image/png" || !bytes.HasPrefix(rec.Body.Bytes(), []byte{0x89, 0x50, 0x4E, 0x47}) {
		t.Fatalf("welcome preview failed: code=%d type=%s len=%d", rec.Code, rec.Header().Get("Content-Type"), rec.Body.Len())
	}

	// 3. Nori simulator endpoint works
	req = httptest.NewRequest(http.MethodPost, "/api/nori/simulate", bytes.NewBufferString(`{"text":"cuanto es 9 * 9","channelId":"sim"}`))
	req.AddCookie(cookie)
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "81") {
		t.Fatalf("simulator failed: code=%d body=%s", rec.Code, rec.Body.String())
	}
}
