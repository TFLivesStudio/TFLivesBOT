package config

import (
	"fmt"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

var snowflakeRe = regexp.MustCompile(`^\d{15,22}$`)

type EnvConfig struct {
	DiscordToken        string
	DiscordClientID     string
	DiscordClientSecret string
	DiscordGuildID      string
	DatabaseURL         string
	DBPoolMax           int32
	Port                int
	DashboardURL        string
	SessionSecret       string
	NodeEnv             string
	LogLevel            string
	DefaultLanguage     string
	AIProviderEnabled   bool
	AIAPIBaseURL        string
	AIAPIKey            string
	AIModel             string
}

func parseBool(raw string) bool {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "1", "true", "yes", "on":
		return true
	default:
		return false
	}
}

func ParseEnv(lookup func(string) string) (*EnvConfig, error) {
	var errs []string
	get := func(k string) string { return strings.TrimSpace(lookup(k)) }

	cfg := &EnvConfig{
		DiscordToken:        get("DISCORD_TOKEN"),
		DiscordClientID:     get("DISCORD_CLIENT_ID"),
		DiscordClientSecret: get("DISCORD_CLIENT_SECRET"),
		DiscordGuildID:      get("DISCORD_GUILD_ID"),
		DatabaseURL:         get("DATABASE_URL"),
		DBPoolMax:           5,
		Port:                3000,
		DashboardURL:        strings.TrimRight(get("DASHBOARD_URL"), "/"),
		SessionSecret:       get("SESSION_SECRET"),
		NodeEnv:             get("NODE_ENV"),
		LogLevel:            strings.ToLower(get("LOG_LEVEL")),
		DefaultLanguage:     strings.ToLower(get("DEFAULT_LANGUAGE")),
		AIProviderEnabled:   parseBool(get("AI_PROVIDER_ENABLED")),
		AIAPIBaseURL:        get("AI_API_BASE_URL"),
		AIAPIKey:            get("AI_API_KEY"),
		AIModel:             get("AI_MODEL"),
	}

	if len(cfg.DiscordToken) < 10 {
		errs = append(errs, "DISCORD_TOKEN: es obligatorio (mínimo 10 caracteres)")
	}
	if !snowflakeRe.MatchString(cfg.DiscordClientID) {
		errs = append(errs, "DISCORD_CLIENT_ID: debe ser un ID numérico válido de Discord")
	}
	if len(cfg.DiscordClientSecret) < 8 {
		errs = append(errs, "DISCORD_CLIENT_SECRET: es obligatorio (mínimo 8 caracteres)")
	}
	if !snowflakeRe.MatchString(cfg.DiscordGuildID) {
		errs = append(errs, "DISCORD_GUILD_ID: debe ser un ID numérico válido de Discord")
	}
	if cfg.DatabaseURL == "" || (!strings.HasPrefix(cfg.DatabaseURL, "postgres://") && !strings.HasPrefix(cfg.DatabaseURL, "postgresql://")) {
		errs = append(errs, "DATABASE_URL: debe comenzar con postgresql:// o postgres://")
	}

	if rawPool := get("DB_POOL_MAX"); rawPool != "" {
		v, err := strconv.Atoi(rawPool)
		if err != nil || v < 1 || v > 25 {
			errs = append(errs, "DB_POOL_MAX: debe ser un entero entre 1 y 25")
		} else {
			cfg.DBPoolMax = int32(v)
		}
	}

	if rawPort := get("PORT"); rawPort != "" {
		v, err := strconv.Atoi(rawPort)
		if err != nil || v < 1 || v > 65535 {
			errs = append(errs, "PORT: debe ser un puerto válido entre 1 y 65535")
		} else {
			cfg.Port = v
		}
	}

	if cfg.DashboardURL == "" {
		errs = append(errs, "DASHBOARD_URL: es obligatorio (ej. https://nori.tflives.com)")
	} else {
		u, err := url.Parse(cfg.DashboardURL)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			errs = append(errs, "DASHBOARD_URL: debe ser una URL HTTP/HTTPS válida")
		}
	}

	if len(cfg.SessionSecret) < 16 {
		errs = append(errs, "SESSION_SECRET: debe tener al menos 16 caracteres")
	}

	if cfg.NodeEnv == "" {
		cfg.NodeEnv = "production"
	}
	switch cfg.LogLevel {
	case "", "info":
		cfg.LogLevel = "info"
	case "debug", "warn", "error":
	default:
		cfg.LogLevel = "info"
	}
	switch cfg.DefaultLanguage {
	case "", "es":
		cfg.DefaultLanguage = "es"
	case "en":
	default:
		cfg.DefaultLanguage = "es"
	}

	if len(errs) > 0 {
		return nil, fmt.Errorf("[Nori] Error de configuración en variables de entorno (.env):\n  - %s\nRevisa .env.example y el README.md para configurarlas correctamente.", strings.Join(errs, "\n  - "))
	}

	return cfg, nil
}

func LoadEnv() (*EnvConfig, error) {
	_ = godotenv.Load()
	return ParseEnv(os.Getenv)
}
