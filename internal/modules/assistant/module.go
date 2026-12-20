package assistant

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/bwmarrin/discordgo"
)

var (
	coolMu    sync.Mutex
	cooldowns = make(map[string]time.Time)
	aiClient  IAProvider
)

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleAssistant,
		Name:           "Motor de Asistencia de Nori",
		Description:    "Respuestas modulares bilingües (ES/EN) con 35+ temas, skills offline (mates, dados, hora, stats), filtro de seguridad y contexto por canal.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"cooldownSeconds": 4,
			"replyOnKeywords": false,
		},
	}
}

func Command() *discordgo.ApplicationCommand {
	return &discordgo.ApplicationCommand{
		Name:        "nori",
		Description: "Pregúntale algo a Nori (detecta automáticamente ES/EN)",
		Options: []*discordgo.ApplicationCommandOption{
			{
				Type:        discordgo.ApplicationCommandOptionString,
				Name:        "pregunta",
				Description: "Tu pregunta o mensaje para Nori",
				Required:    true,
			},
		},
	}
}

func ConvertResponses(rows []db.NoriResponse) []ScriptedResponse {
	out := make([]ScriptedResponse, 0, len(rows))
	for _, r := range rows {
		out = append(out, ScriptedResponse{
			ID:              r.ID,
			Category:        r.Category,
			TriggerKeywords: r.TriggerKeywords,
			ChannelID:       r.ChannelID,
			ResponseES:      r.ResponseES,
			ResponseEN:      r.ResponseEN,
			Priority:        r.Priority,
			Enabled:         r.Enabled,
		})
	}
	return out
}

func ConvertContext(row *db.ChannelContext) *ChannelContextInfo {
	if row == nil {
		return nil
	}
	return &ChannelContextInfo{
		ChannelID:      row.ChannelID,
		Label:          row.Label,
		Description:    row.Description,
		CustomRules:    row.CustomRules,
		AllowAutoReply: row.AllowAutoReply,
	}
}

func guildStats(a *app.Context, guildID string) *GuildStatsSnapshot {
	g, err := a.Session.State.Guild(guildID)
	if err != nil || g == nil {
		return nil
	}
	return &GuildStatsSnapshot{
		GuildName:   g.Name,
		MemberCount: g.MemberCount,
		BoostCount:  g.PremiumSubscriptionCount,
		BoostTier:   int(g.PremiumTier),
	}
}

func Register(a *app.Context) {
	aiClient = NewIAProvider(a.Env)

	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.MessageCreate) {
		if m.GuildID == "" || m.Author == nil || m.Author.Bot || s.State.User == nil {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleAssistant) {
			return
		}

		mentioned := false
		for _, u := range m.Mentions {
			if u.ID == s.State.User.ID {
				mentioned = true
				break
			}
		}
		cfg := a.Modules.GetConfig(ctx, m.GuildID, config.ModuleAssistant)
		if !mentioned && !app.BoolConfig(cfg, "replyOnKeywords", false) {
			return
		}

		chCtx, _ := a.Repo.GetChannelContext(ctx, m.GuildID, m.ChannelID)
		if !mentioned && chCtx != nil && !chCtx.AllowAutoReply {
			return
		}

		coolSec := app.IntConfig(cfg, "cooldownSeconds", 4)
		if coolSec < 1 {
			coolSec = 1
		}
		ck := m.GuildID + ":" + m.Author.ID
		coolMu.Lock()
		last := cooldowns[ck]
		now := time.Now()
		if now.Sub(last) < time.Duration(coolSec)*time.Second {
			coolMu.Unlock()
			return
		}
		cooldowns[ck] = now
		coolMu.Unlock()

		cleaned := strings.ReplaceAll(m.Content, "<@"+s.State.User.ID+">", "")
		cleaned = strings.ReplaceAll(cleaned, "<@!"+s.State.User.ID+">", "")
		cleaned = strings.TrimSpace(cleaned)
		if cleaned == "" && mentioned {
			_, _ = s.ChannelMessageSendReply(m.ChannelID, "¡Dime! Soy **Nori** 💙 ¿En qué te ayudo hoy?", m.Reference())
			return
		}

		rows, _ := a.Repo.ListNoriResponses(ctx, m.GuildID, true)
		settings, _ := a.Repo.GetSettings(ctx, m.GuildID)
		defLang := "es"
		if settings != nil && settings.DefaultLanguage == "en" {
			defLang = "en"
		}

		res := GenerateReply(ctx, GenerateInput{
			Text:           cleaned,
			ChannelID:      m.ChannelID,
			DefaultLang:    defLang,
			Responses:      ConvertResponses(rows),
			ChannelContext: ConvertContext(chCtx),
			GuildStats:     guildStats(a, m.GuildID),
			AIProvider:     aiClient,
		})

		if res.ShouldLogToGeneralLogs {
			alert := core.NewNoriEmbed("Seguridad • Alerta crítica")
			alert.Title = "Contenido grave/ilegal bloqueado por Nori"
			alert.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: m.Author.String() + " (<@" + m.Author.ID + ">)", Inline: true},
				{Name: "Canal", Value: "<#" + m.ChannelID + ">", Inline: true},
				{Name: "Acción", Value: "Rechazo inmediato sin humor ni sarcasmo."},
			}
			a.LogGeneral(ctx, m.GuildID, alert)
		}

		if !mentioned && res.Source == "fallback" {
			return
		}

		_, _ = s.ChannelMessageSendComplex(m.ChannelID, &discordgo.MessageSend{
			Content:         res.Reply,
			Reference:       m.Reference(),
			AllowedMentions: &discordgo.MessageAllowedMentions{},
		})
	})
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "nori" || i.GuildID == "" {
		return false
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleAssistant) {
		a.ReplyEphemeral(i, "Mi módulo de asistencia está desactivado en este momento.")
		return true
	}
	opts := app.OptionMap(i)
	q := opts["pregunta"].StringValue()
	rows, _ := a.Repo.ListNoriResponses(ctx, i.GuildID, true)
	chCtx, _ := a.Repo.GetChannelContext(ctx, i.GuildID, i.ChannelID)
	settings, _ := a.Repo.GetSettings(ctx, i.GuildID)
	defLang := "es"
	if settings != nil && settings.DefaultLanguage == "en" {
		defLang = "en"
	}

	res := GenerateReply(ctx, GenerateInput{
		Text:           q,
		ChannelID:      i.ChannelID,
		DefaultLang:    defLang,
		Responses:      ConvertResponses(rows),
		ChannelContext: ConvertContext(chCtx),
		GuildStats:     guildStats(a, i.GuildID),
		AIProvider:     aiClient,
	})

	if res.ShouldLogToGeneralLogs {
		alert := core.NewNoriEmbed("Seguridad • Alerta crítica")
		alert.Title = "Contenido grave/ilegal bloqueado en /nori"
		if i.Member != nil && i.Member.User != nil {
			alert.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: i.Member.User.String() + " (<@" + i.Member.User.ID + ">)", Inline: true},
				{Name: "Canal", Value: "<#" + i.ChannelID + ">", Inline: true},
			}
		}
		a.LogGeneral(ctx, i.GuildID, alert)
	}

	emb := core.NewNoriEmbed("Nori • " + strings.ToUpper(res.Lang))
	emb.Description = res.Reply
	a.ReplyEmbed(i, emb, false)
	return true
}
