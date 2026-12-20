package config

import (
	"strings"
	"testing"
)

func validEnvMap() map[string]string {
	return map[string]string{
		"DISCORD_TOKEN":         "MTEyMzQ1Njc4OTAxMjM0NTY3.fake.token12345",
		"DISCORD_CLIENT_ID":     "123456789012345678",
		"DISCORD_CLIENT_SECRET": "super-secret-value",
		"DISCORD_GUILD_ID":      "987654321098765432",
		"DATABASE_URL":          "postgresql://user:pass@localhost:5432/nori",
		"DASHBOARD_URL":         "https://nori.tflives.com/",
		"SESSION_SECRET":        "0123456789abcdef0123456789abcdef",
		"PORT":                  "3000",
		"DB_POOL_MAX":           "5",
	}
}

func mapLookup(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func TestParseEnv_Valid(t *testing.T) {
	cfg, err := ParseEnv(mapLookup(validEnvMap()))
	if err != nil {
		t.Fatalf("expected valid env, got error: %v", err)
	}
	if cfg.DashboardURL != "https://nori.tflives.com" {
		t.Fatalf("expected trailing slash trimmed, got %q", cfg.DashboardURL)
	}
	if cfg.Port != 3000 || cfg.DBPoolMax != 5 {
		t.Fatalf("unexpected port/pool: %d / %d", cfg.Port, cfg.DBPoolMax)
	}
	if cfg.DefaultLanguage != "es" || cfg.LogLevel != "info" {
		t.Fatalf("unexpected defaults: lang=%s log=%s", cfg.DefaultLanguage, cfg.LogLevel)
	}
	if cfg.AIProviderEnabled {
		t.Fatal("AIProviderEnabled should default to false")
	}
}

func TestParseEnv_RejectsMissingAndInvalid(t *testing.T) {
	_, err := ParseEnv(func(string) string { return "" })
	if err == nil {
		t.Fatal("expected error for empty env")
	}
	msg := err.Error()
	for _, want := range []string{"DISCORD_TOKEN", "DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_GUILD_ID", "DATABASE_URL", "DASHBOARD_URL", "SESSION_SECRET"} {
		if !strings.Contains(msg, want) {
			t.Errorf("expected error mentioning %s, got: %s", want, msg)
		}
	}

	bad := validEnvMap()
	bad["PORT"] = "70000"
	bad["DB_POOL_MAX"] = "99"
	bad["DATABASE_URL"] = "mysql://bad"
	if _, err := ParseEnv(mapLookup(bad)); err == nil {
		t.Fatal("expected error for invalid PORT/DB_POOL_MAX/DATABASE_URL")
	}
}

func TestParseEnv_BoolAndLangVariants(t *testing.T) {
	m := validEnvMap()
	m["AI_PROVIDER_ENABLED"] = "true"
	m["DEFAULT_LANGUAGE"] = "EN"
	m["LOG_LEVEL"] = "DEBUG"
	cfg, err := ParseEnv(mapLookup(m))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !cfg.AIProviderEnabled || cfg.DefaultLanguage != "en" || cfg.LogLevel != "debug" {
		t.Fatalf("unexpected parsed values: %+v", cfg)
	}
}

func TestModuleDefaultsAndAlwaysActive(t *testing.T) {
	if !AlwaysActiveModules[ModuleRules] || !AlwaysActiveModules[ModuleWelcome] {
		t.Fatal("rules and welcome must always be active")
	}
	disabledByDefault := []ModuleKey{
		ModuleAutoroles, ModuleTempRoles, ModuleMusic,
		ModuleStreamAlerts, ModuleGameServerStatus, ModuleMinigames,
	}
	for _, k := range disabledByDefault {
		if DefaultModuleStates[k] {
			t.Errorf("module %s must be disabled by default", k)
		}
	}
	if DefaultJTCUserLimit != 5 || MaxOpenTicketsUser != 3 || NoriColor != 0x509efc {
		t.Fatal("core constants violated")
	}
	if len(TicketCategories) != 5 {
		t.Fatalf("expected 5 ticket categories, got %d", len(TicketCategories))
	}
}
