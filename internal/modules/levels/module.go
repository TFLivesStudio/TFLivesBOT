package levels

import (
	"context"
	"fmt"
	"math/rand"
	"strings"
	"sync"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

var (
	xpMu        sync.Mutex
	xpCooldowns = make(map[string]time.Time)
)

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleLevels,
		Name:           "Niveles, XP y Top 10",
		Description:    "Sistema de XP por actividad de texto con cooldown anti-spam, roles por metas (10, 30, 50) y Top 10 determinístico.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"cooldownSeconds": 60,
			"minXp":           15,
			"maxXp":           25,
		},
	}
}

func Commands() []*discordgo.ApplicationCommand {
	opt := []*discordgo.ApplicationCommandOption{
		{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario a consultar"},
	}
	return []*discordgo.ApplicationCommand{
		{Name: "rank", Description: "Muestra tu nivel, puesto, barra de progreso y próxima meta", Options: opt},
		{Name: "nivel", Description: "Muestra tu nivel, puesto, barra de progreso y próxima meta", Options: opt},
		{Name: "leaderboard", Description: "Muestra el Top 10 de usuarios por XP (sin puestos repetidos)"},
		{Name: "top", Description: "Muestra el Top 10 de usuarios por XP (sin puestos repetidos)"},
	}
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.MessageCreate) {
		if m.GuildID == "" || m.Author == nil || m.Author.Bot || len(strings.TrimSpace(m.Content)) < 2 {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLevels) {
			return
		}
		cfg := a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLevels)
		cool := app.IntConfig(cfg, "cooldownSeconds", 60)
		if cool < 5 {
			cool = 5
		}
		key := m.GuildID + ":" + m.Author.ID
		now := time.Now().UTC()

		xpMu.Lock()
		last := xpCooldowns[key]
		if now.Sub(last) < time.Duration(cool)*time.Second {
			xpMu.Unlock()
			return
		}
		xpCooldowns[key] = now
		xpMu.Unlock()

		minXP := max(1, app.IntConfig(cfg, "minXp", 15))
		maxXP := max(minXP, app.IntConfig(cfg, "maxXp", 25))
		gained := minXP + rand.Intn(maxXP-minXP+1)

		existing, _ := a.Repo.GetUserLevel(ctx, m.GuildID, m.Author.ID)
		oldLvl, oldXP := 0, 0
		if existing != nil {
			oldLvl, oldXP = existing.Level, existing.XP
		}
		newXP := oldXP + gained
		newLvl := GetLevelFromXP(newXP)
		_ = a.Repo.UpsertUserLevel(ctx, m.GuildID, m.Author.ID, newXP, newLvl, now)

		if newLvl > oldLvl {
			rewards, _ := a.Repo.ListLevelRoleRewards(ctx, m.GuildID)
			milestones := make([]Milestone, 0, len(rewards))
			for _, r := range rewards {
				milestones = append(milestones, Milestone{Level: r.Level, RoleID: r.RoleID})
			}
			eligible := GetEligibleMilestoneRole(newLvl, milestones)
			unlockedLine := ""
			if eligible != nil {
				hasRole := false
				if m.Member != nil {
					for _, rid := range m.Member.Roles {
						if rid == eligible.RoleID {
							hasRole = true
						} else {
							for _, ms := range milestones {
								if ms.RoleID == rid && rid != eligible.RoleID {
									_ = s.GuildMemberRoleRemove(m.GuildID, m.Author.ID, rid)
								}
							}
						}
					}
				}
				if !hasRole {
					if err := s.GuildMemberRoleAdd(m.GuildID, m.Author.ID, eligible.RoleID); err == nil {
						unlockedLine = fmt.Sprintf("\n🏅 ¡Desbloqueaste el rango <@&%s> (hito Nv. %d)!", eligible.RoleID, eligible.Level)
					}
				}
			}

			settings, _ := a.Repo.GetSettings(ctx, m.GuildID)
			if settings != nil && settings.LevelUpMessagesEnabled {
				targetCh := m.ChannelID
				if settings.LevelUpChannelID != nil && *settings.LevelUpChannelID != "" {
					targetCh = *settings.LevelUpChannelID
				}
				emb := core.NewNoriEmbed("Nori • ¡Nuevo Nivel!")
				emb.Title = "¡Subiste de nivel! ✨"
				emb.Description = fmt.Sprintf("¡Felicidades <@%s>! Ya eres **Nivel %d** (%d XP).%s", m.Author.ID, newLvl, newXP, unlockedLine)
				emb.Thumbnail = &discordgo.MessageEmbedThumbnail{URL: m.Author.AvatarURL("256")}
				_, _ = s.ChannelMessageSendEmbed(targetCh, emb)
			}
		}
	})
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	cmd := i.ApplicationCommandData().Name
	switch cmd {
	case "rank", "nivel", "leaderboard", "top":
	default:
		return false
	}
	if i.GuildID == "" {
		return true
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleLevels) {
		a.ReplyEphemeral(i, "El módulo de niveles y XP está desactivado actualmente.")
		return true
	}

	if cmd == "rank" || cmd == "nivel" {
		opts := app.OptionMap(i)
		target := i.Member.User
		if u, ok := opts["usuario"]; ok {
			target = u.UserValue(a.Session)
		}
		row, _ := a.Repo.GetUserLevel(ctx, i.GuildID, target.ID)
		allRows, _ := a.Repo.ListUserLevels(ctx, i.GuildID, 0)
		rankDisplay := "Sin clasificar"
		for idx, r := range allRows {
			if r.UserID == target.ID {
				rankDisplay = fmt.Sprintf("#%d de %d", idx+1, len(allRows))
				break
			}
		}
		xp := 0
		if row != nil {
			xp = row.XP
		}
		prog := GetLevelProgress(xp)
		rewards, _ := a.Repo.ListLevelRoleRewards(ctx, i.GuildID)
		milestones := make([]Milestone, 0, len(rewards))
		for _, r := range rewards {
			milestones = append(milestones, Milestone{Level: r.Level, RoleID: r.RoleID})
		}
		curMs := GetEligibleMilestoneRole(prog.Level, milestones)
		curTxt := "Ninguno aún"
		if curMs != nil {
			curTxt = fmt.Sprintf("<@&%s> (Nv. %d)", curMs.RoleID, curMs.Level)
		}
		nextTxt := "¡Máxima alcanzada!"
		for _, m := range milestones {
			if m.Level > prog.Level {
				nextTxt = fmt.Sprintf("Nv. %d (<@&%s>)", m.Level, m.RoleID)
				break
			}
		}
		bar := RenderProgressBar(prog.ProgressRatio, 12)
		pct := int(prog.ProgressRatio * 100)
		emb := core.NewNoriEmbed("Niveles • Progreso")
		emb.Title = "Nivel de " + target.Username
		emb.Thumbnail = &discordgo.MessageEmbedThumbnail{URL: target.AvatarURL("256")}
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Puesto", Value: "**" + rankDisplay + "**", Inline: true},
			{Name: "Nivel actual", Value: fmt.Sprintf("**%d**", prog.Level), Inline: true},
			{Name: "XP Total", Value: fmt.Sprintf("**%d**", prog.TotalXP), Inline: true},
			{Name: "Rango por hito", Value: curTxt, Inline: true},
			{Name: "Próxima meta", Value: nextTxt, Inline: true},
			{Name: fmt.Sprintf("Progreso al nivel %d", prog.Level+1), Value: fmt.Sprintf("`%s` **%d%%** (%d/%d XP)", bar, pct, prog.XPIntoLevel, prog.XPNeeded)},
		}
		a.ReplyEmbed(i, emb, false)
		return true
	}

	rows, _ := a.Repo.ListUserLevels(ctx, i.GuildID, 10)
	entries := make([]LeaderboardEntry, 0, len(rows))
	for _, r := range rows {
		entries = append(entries, LeaderboardEntry{UserID: r.UserID, XP: r.XP, Level: r.Level, ReachedXPAt: r.ReachedXPAt})
	}
	ranked := SortLeaderboardTop10(entries)
	desc := "Todavía no hay actividad registrada. ¡Habla en los canales de texto para aparecer en el Top 10!"
	if len(ranked) > 0 {
		medals := []string{"🥇", "🥈", "🥉"}
		var lines []string
		for _, r := range ranked {
			prefix := fmt.Sprintf("**#%d**", r.Rank)
			if r.Rank <= 3 {
				prefix = medals[r.Rank-1]
			}
			lines = append(lines, fmt.Sprintf("%s <@%s> — Nivel **%d** • **%d** XP", prefix, r.UserID, r.Level, r.XP))
		}
		desc = strings.Join(lines, "\n")
	}
	emb := core.NewNoriEmbed("Niveles • Top 10")
	emb.Title = "Tabla de Clasificación — Top 10"
	emb.Description = desc
	a.ReplyEmbed(i, emb, false)
	return true
}
