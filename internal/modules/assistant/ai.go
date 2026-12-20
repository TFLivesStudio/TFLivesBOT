package assistant

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
)

type IAProvider interface {
	Name() string
	Enabled() bool
	Generate(ctx context.Context, message, lang string, chCtx *ChannelContextInfo) (string, bool)
}

type NullIAProvider struct{}

func (NullIAProvider) Name() string                                                         { return "none" }
func (NullIAProvider) Enabled() bool                                                        { return false }
func (NullIAProvider) Generate(context.Context, string, string, *ChannelContextInfo) (string, bool) {
	return "", false
}

type OpenAICompatibleProvider struct {
	baseURL string
	apiKey  string
	model   string
	enabled bool
}

func NewIAProvider(env *config.EnvConfig) IAProvider {
	if env == nil || !env.AIProviderEnabled || env.AIAPIBaseURL == "" || env.AIAPIKey == "" || env.AIModel == "" {
		return NullIAProvider{}
	}
	return &OpenAICompatibleProvider{
		baseURL: strings.TrimRight(env.AIAPIBaseURL, "/"),
		apiKey:  env.AIAPIKey,
		model:   env.AIModel,
		enabled: true,
	}
}

func (p *OpenAICompatibleProvider) Name() string  { return "openai-compatible" }
func (p *OpenAICompatibleProvider) Enabled() bool { return p.enabled }

func (p *OpenAICompatibleProvider) Generate(ctx context.Context, message, lang string, chCtx *ChannelContextInfo) (string, bool) {
	if !p.enabled {
		return "", false
	}
	sys := "Eres Nori, la mascota oficial de TFLives. Tono ligeramente femenina, amigable, clara y servicial."
	if lang == "en" {
		sys += " Respond strictly in English."
	} else {
		sys += " Responde estrictamente en español."
	}
	if chCtx != nil && chCtx.Description != "" {
		sys += " Contexto (" + chCtx.Label + "): " + chCtx.Description
	}
	if chCtx != nil && chCtx.CustomRules != "" {
		sys += " Reglas del canal: " + chCtx.CustomRules
	}
	if len(message) > 1200 {
		message = message[:1200]
	}
	payload := map[string]any{
		"model": p.model,
		"messages": []map[string]string{
			{"role": "system", "content": sys},
			{"role": "user", "content": message},
		},
		"max_tokens":  250,
		"temperature": 0.6,
	}
	body, _ := json.Marshal(payload)
	reqCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, p.baseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return "", false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+p.apiKey)
	resp, err := http.DefaultClient.Do(req)
	if err != nil || resp.StatusCode != 200 {
		if resp != nil {
			resp.Body.Close()
		}
		return "", false
	}
	defer resp.Body.Close()
	var decoded struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&decoded); err != nil || len(decoded.Choices) == 0 {
		return "", false
	}
	txt := strings.TrimSpace(decoded.Choices[0].Message.Content)
	return txt, txt != ""
}
