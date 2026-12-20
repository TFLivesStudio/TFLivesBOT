package automod

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/moderation"
	"github.com/bwmarrin/discordgo"
)

var globalTracker = NewSpamTracker(500)

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleAutomod,
		Name:           "Automoderación",
		Description:    "Bloquea invitaciones, enlaces no autorizados (con whitelist ej. modrinth.com), spam, menciones masivas y palabras prohibidas.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"blockInvites":                 true,
			"blockLinks":                   true,
			"spamMaxMessages":              5,
			"spamWindowMs":                 5000,
			"compromisedChannelsThreshold": 3,
			"compromisedWindowMs":          30000,
			"maxMentions":                  5,
			"bannedWords":                  []string{},
			"compromisedAction":            "timeout",
		},
	}
}

func Command() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageGuild)
	return &discordgo.ApplicationCommand{
		Name:                     "automod",
		Description:              "Gestiona la automoderación, whitelist y palabras prohibidas",
		DefaultMemberPermissions: &perm,
		Options: []*discordgo.ApplicationCommandOption{
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "status", Description: "Muestra la configuración activa de automod"},
			{
				Type: discordgo.ApplicationCommandOptionSubCommandGroup, Name: "whitelist", Description: "Dominios permitidos",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "add", Description: "Añade un dominio seguro", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionString, Name: "dominio", Description: "Ej. modrinth.com", Required: true}}},
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "remove", Description: "Quita un dominio", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionString, Name: "dominio", Description: "Dominio", Required: true}}},
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "list", Description: "Lista dominios permitidos"},
				},
			},
			{
				Type: discordgo.ApplicationCommandOptionSubCommandGroup, Name: "badword", Description: "Palabras prohibidas",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "add", Description: "Añade palabra prohibida", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionString, Name: "palabra", Description: "Palabra", Required: true}}},
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "remove", Description: "Quita palabra prohibida", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionString, Name: "palabra", Description: "Palabra", Required: true}}},
					{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "list", Description: "Lista palabras prohibidas"},
				},
			},
		},
	}
}

func configFromMap(raw map[string]any) Config {
	def := DefaultConfig()
	return Config{
		BlockInvites:                 app.BoolConfig(raw, "blockInvites", def.BlockInvites),
		BlockLinks:                   app.BoolConfig(raw, "blockLinks", def.BlockLinks),
		SpamMaxMessages:              app.IntConfig(raw, "spamMaxMessages", def.SpamMaxMessages),
		SpamWindow:                   time.Duration(app.IntConfig(raw, "spamWindowMs", int(def.SpamWindow.Milliseconds()))) * time.Millisecond,
		CompromisedChannelsThreshold: app.IntConfig(raw, "compromisedChannelsThreshold", def.CompromisedChannelsThreshold),
		CompromisedWindow:            time.Duration(app.IntConfig(raw, "compromisedWindowMs", int(def.CompromisedWindow.Milliseconds()))) * time.Millisecond,
		MaxMentions:                  app.IntConfig(raw, "maxMentions", def.MaxMentions),
		BannedWords:                  app.StringSliceConfig(raw, "bannedWords"),
		CompromisedAction:            app.StringConfig(raw, "compromisedAction", def.CompromisedAction),
	}
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.MessageCreate) {
		if m.GuildID == "" || m.Author == nil || m.Author.Bot {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleAutomod) {
			return
		}
		if m.Member != nil {
			m.Member.User = m.Author
			if a.IsGuildAdmin(ctx, m.GuildID, m.Member) {
				return
			}
		}

		cfg := configFromMap(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleAutomod))
		whitelist, _ := a.Repo.ListWhitelistDomains(ctx, m.GuildID)
		mentions := len(m.Mentions) + len(m.MentionRoles)
		if m.MentionEveryone {
			mentions += 5
		}

		eval := EvaluateAutomod(EvalInput{
			GuildID:      m.GuildID,
			UserID:       m.Author.ID,
			ChannelID:    m.ChannelID,
			Content:      m.Content,
			MentionCount: mentions,
		}, cfg, whitelist, globalTracker)

		if !eval.Violated {
			return
		}
		_ = s.ChannelMessageDelete(m.ChannelID, m.ID)

		var lines []string
		for _, v := range eval.Violations {
			lines = append(lines, "• "+v.Detail)
		}
		emb := core.NewNoriEmbed("Automod • Acción automática")
		emb.Title = "Mensaje bloqueado por Automod"
		if eval.SuspectedCompromised {
			emb.Title = "Alerta de posible cuenta comprometida"
		}
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", m.Author.String(), m.Author.ID), Inline: true},
			{Name: "Canal", Value: "<#" + m.ChannelID + ">", Inline: true},
			{Name: "Motivos", Value: strings.Join(lines, "\n")},
		}

		botID := "nori"
		if s.State.User != nil {
			botID = s.State.User.ID
		}
		if eval.SuspectedCompromised && cfg.CompromisedAction != "none" {
			if cfg.CompromisedAction == "softban" {
				if err := s.GuildBanCreateWithReason(m.GuildID, m.Author.ID, "[Automod] Posible cuenta comprometida", 1); err == nil {
					_ = s.GuildBanDelete(m.GuildID, m.Author.ID)
					_, _ = a.Repo.CreateModerationCase(ctx, m.GuildID, m.Author.ID, botID, "softban", "Posible cuenta comprometida detectada por automod", true, nil)
					emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{Name: "Acción aplicada", Value: "Softban automático (limpieza 24h)."})
				}
			} else {
				until := time.Now().UTC().Add(6 * time.Hour)
				_ = s.GuildMemberTimeout(m.GuildID, m.Author.ID, &until)
				durMs := (6 * time.Hour).Milliseconds()
				_, _ = a.Repo.CreateModerationCase(ctx, m.GuildID, m.Author.ID, botID, "timeout", "Posible cuenta comprometida detectada por automod", true, &durMs)
				emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{Name: "Acción aplicada", Value: "Timeout preventivo de 6h."})
			}
		} else {
			moderation.ApplyWarnWithEscalation(ctx, a, m.GuildID, m.Author.ID, botID, eval.Violations[0].Detail, moderation.ActionAutomod)
		}

		a.LogGeneral(ctx, m.GuildID, emb)

		if notice, err := s.ChannelMessageSend(m.ChannelID, fmt.Sprintf("<@%s>, tu mensaje fue eliminado por automoderación: **%s**.", m.Author.ID, eval.Violations[0].Detail)); err == nil && notice != nil {
			go func(chID, msgID string) {
				time.Sleep(6 * time.Second)
				_ = s.ChannelMessageDelete(chID, msgID)
			}(m.ChannelID, notice.ID)
		}
	})
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "automod" || i.GuildID == "" {
		return false
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden gestionar automod.")
		return true
	}
	group, sub := app.SubcommandPath(i)
	opts := app.OptionMap(i)

	if group == "" && sub == "status" {
		enabled := a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleAutomod)
		cfg := configFromMap(a.Modules.GetConfig(ctx, i.GuildID, config.ModuleAutomod))
		wl, _ := a.Repo.ListWhitelistDomains(ctx, i.GuildID)
		stateTxt := "🔴 Desactivado"
		if enabled {
			stateTxt = "🟢 Activo"
		}
		wlTxt := "Vacía"
		if len(wl) > 0 {
			wlTxt = "`" + strings.Join(wl, "`, `") + "`"
		}
		emb := core.NewNoriEmbed("Automod • Estado")
		emb.Title = "Configuración activa de Automod"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Estado", Value: stateTxt, Inline: true},
			{Name: "Invitaciones", Value: fmt.Sprintf("%v", cfg.BlockInvites), Inline: true},
			{Name: "Enlaces", Value: fmt.Sprintf("%v", cfg.BlockLinks), Inline: true},
			{Name: "Máx. menciones", Value: fmt.Sprintf("%d", cfg.MaxMentions), Inline: true},
			{Name: "Spam máx.", Value: fmt.Sprintf("%d / %ds", cfg.SpamMaxMessages, int(cfg.SpamWindow.Seconds())), Inline: true},
			{Name: "Cuenta comprometida", Value: cfg.CompromisedAction, Inline: true},
			{Name: "Whitelist", Value: wlTxt},
			{Name: "Palabras prohibidas", Value: fmt.Sprintf("%d registradas", len(cfg.BannedWords))},
		}
		a.ReplyEmbed(i, emb, true)
		return true
	}

	if group == "badword" {
		cfg := configFromMap(a.Modules.GetConfig(ctx, i.GuildID, config.ModuleAutomod))
		if sub == "list" {
			desc := "No hay palabras prohibidas."
			if len(cfg.BannedWords) > 0 {
				var lines []string
				for _, w := range cfg.BannedWords {
					lines = append(lines, "• `"+w+"`")
				}
				desc = strings.Join(lines, "\n")
			}
			emb := core.NewNoriEmbed("Automod • Palabras prohibidas")
			emb.Title = "Palabras bloqueadas"
			emb.Description = desc
			a.ReplyEmbed(i, emb, true)
			return true
		}
		word := strings.ToLower(strings.TrimSpace(opts["palabra"].StringValue()))
		if sub == "add" {
			seen := false
			next := append([]string(nil), cfg.BannedWords...)
			for _, w := range next {
				if strings.ToLower(w) == word {
					seen = true
				}
			}
			if !seen {
				next = append(next, word)
			}
			_, _, _ = a.Modules.UpdateConfig(ctx, i.GuildID, config.ModuleAutomod, map[string]any{"bannedWords": next})
			a.ReplyEphemeral(i, fmt.Sprintf("Palabra `%s` añadida al filtro.", word))
			return true
		}
		if sub == "remove" {
			var next []string
			for _, w := range cfg.BannedWords {
				if strings.ToLower(w) != word {
					next = append(next, w)
				}
			}
			_, _, _ = a.Modules.UpdateConfig(ctx, i.GuildID, config.ModuleAutomod, map[string]any{"bannedWords": next})
			a.ReplyEphemeral(i, fmt.Sprintf("Palabra `%s` eliminada del filtro.", word))
			return true
		}
	}

	if group == "whitelist" {
		if sub == "list" {
			wl, _ := a.Repo.ListWhitelistDomains(ctx, i.GuildID)
			desc := "No hay dominios en la whitelist."
			if len(wl) > 0 {
				var lines []string
				for _, d := range wl {
					lines = append(lines, "• `"+d+"`")
				}
				desc = strings.Join(lines, "\n")
			}
			emb := core.NewNoriEmbed("Automod • Whitelist")
			emb.Title = "Dominios permitidos"
			emb.Description = desc
			a.ReplyEmbed(i, emb, true)
			return true
		}
		domain := NormalizeDomain(opts["dominio"].StringValue())
		if domain == "" || !strings.Contains(domain, ".") {
			a.ReplyEphemeral(i, "Introduce un dominio válido (por ejemplo: `modrinth.com`).")
			return true
		}
		if sub == "add" {
			addedBy := "admin"
			if i.Member != nil && i.Member.User != nil {
				addedBy = i.Member.User.ID
			}
			_ = a.Repo.AddWhitelistDomain(ctx, i.GuildID, domain, addedBy)
			a.ReplyEphemeral(i, fmt.Sprintf("Dominio `%s` añadido a la whitelist.", domain))
			return true
		}
		if sub == "remove" {
			removed, _ := a.Repo.RemoveWhitelistDomain(ctx, i.GuildID, domain)
			if removed {
				a.ReplyEphemeral(i, fmt.Sprintf("Dominio `%s` eliminado de la whitelist.", domain))
			} else {
				a.ReplyEphemeral(i, fmt.Sprintf("El dominio `%s` no estaba en la whitelist.", domain))
			}
			return true
		}
	}
	return true
}
