package logs

import (
	"context"
	"fmt"
	"strings"
	"sync"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

type cachedMsg struct {
	authorID  string
	authorTag string
	channelID string
	content   string
	guildID   string
}

var (
	cacheMu    sync.Mutex
	msgOrder   []string
	msgCache   = make(map[string]cachedMsg)
	maxMsgKeep = 100
)

func rememberMsg(m *discordgo.Message) {
	if m == nil || m.Author == nil || m.Author.Bot || m.GuildID == "" {
		return
	}
	cacheMu.Lock()
	defer cacheMu.Unlock()
	if _, exists := msgCache[m.ID]; !exists {
		if len(msgCache) >= maxMsgKeep && len(msgOrder) > 0 {
			old := msgOrder[0]
			msgOrder = msgOrder[1:]
			delete(msgCache, old)
		}
		msgOrder = append(msgOrder, m.ID)
	}
	msgCache[m.ID] = cachedMsg{
		authorID:  m.Author.ID,
		authorTag: m.Author.String(),
		channelID: m.ChannelID,
		content:   m.Content,
		guildID:   m.GuildID,
	}
}

func truncate(s string, maxLen int) string {
	if strings.TrimSpace(s) == "" {
		return "*(vacío)*"
	}
	if len(s) > maxLen {
		return s[:maxLen-3] + "..."
	}
	return s
}

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleLogs,
		Name:           "Doble Sistema de Logs",
		Description:    "Registra eventos del servidor en el canal general de logs y mantiene un canal exclusivo para tickets.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"logMessageEdits":   true,
			"logMessageDeletes": true,
			"logMemberEvents":   true,
			"logRoleEvents":     true,
			"logChannelEvents":  true,
			"logVoiceEvents":    true,
		},
	}
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.MessageCreate) {
		rememberMsg(m.Message)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.MessageUpdate) {
		if m.GuildID == "" || m.Author == nil || m.Author.Bot {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		if !app.BoolConfig(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs), "logMessageEdits", true) {
			return
		}
		cacheMu.Lock()
		prev := msgCache[m.ID]
		cacheMu.Unlock()
		rememberMsg(m.Message)
		if prev.content == m.Content {
			return
		}
		emb := core.NewNoriEmbed("Logs • Mensaje editado")
		emb.Title = "Mensaje editado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Autor", Value: fmt.Sprintf("%s (<@%s>)", m.Author.String(), m.Author.ID), Inline: true},
			{Name: "Canal", Value: "<#" + m.ChannelID + ">", Inline: true},
			{Name: "Antes", Value: truncate(prev.content, 900)},
			{Name: "Después", Value: truncate(m.Content, 900)},
		}
		a.LogGeneral(ctx, m.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.MessageDelete) {
		if m.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		if !app.BoolConfig(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs), "logMessageDeletes", true) {
			return
		}
		cacheMu.Lock()
		prev, ok := msgCache[m.ID]
		delete(msgCache, m.ID)
		cacheMu.Unlock()

		author := "Desconocido"
		content := ""
		if ok {
			author = fmt.Sprintf("%s (<@%s>)", prev.authorTag, prev.authorID)
			content = prev.content
		} else if m.BeforeDelete != nil {
			if m.BeforeDelete.Author != nil {
				author = fmt.Sprintf("%s (<@%s>)", m.BeforeDelete.Author.String(), m.BeforeDelete.Author.ID)
			}
			content = m.BeforeDelete.Content
		}
		emb := core.NewNoriEmbed("Logs • Mensaje borrado")
		emb.Title = "Mensaje eliminado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Autor", Value: author, Inline: true},
			{Name: "Canal", Value: "<#" + m.ChannelID + ">", Inline: true},
			{Name: "Contenido", Value: truncate(content, 900)},
		}
		if m.BeforeDelete != nil && len(m.BeforeDelete.Attachments) > 0 {
			var lines []string
			for _, att := range m.BeforeDelete.Attachments {
				lines = append(lines, fmt.Sprintf("• [%s](%s)", att.Filename, att.URL))
			}
			emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{
				Name:  "Adjuntos",
				Value: truncate(strings.Join(lines, "\n"), 900),
			})
		}
		a.LogGeneral(ctx, m.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.MessageDeleteBulk) {
		if m.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		if !app.BoolConfig(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs), "logMessageDeletes", true) {
			return
		}
		emb := core.NewNoriEmbed("Logs • Borrado masivo")
		emb.Title = "Mensajes eliminados en bloque"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: "<#" + m.ChannelID + ">", Inline: true},
			{Name: "Cantidad", Value: fmt.Sprintf("%d", len(m.Messages)), Inline: true},
		}
		a.LogGeneral(ctx, m.GuildID, emb)
	})

	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.GuildMemberAdd) {
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		if !app.BoolConfig(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs), "logMemberEvents", true) {
			return
		}
		count := 0
		if g, err := s.State.Guild(m.GuildID); err == nil {
			count = g.MemberCount
		}
		emb := core.NewNoriEmbed("Logs • Entrada")
		emb.Title = "Miembro se unió al servidor"
		emb.Thumbnail = &discordgo.MessageEmbedThumbnail{URL: m.User.AvatarURL("256")}
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", m.User.String(), m.User.ID), Inline: true},
			{Name: "Total miembros", Value: fmt.Sprintf("%d", count), Inline: true},
		}
		a.LogGeneral(ctx, m.GuildID, emb)
	})

	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.GuildMemberRemove) {
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		if !app.BoolConfig(a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs), "logMemberEvents", true) {
			return
		}
		count := 0
		if g, err := s.State.Guild(m.GuildID); err == nil {
			count = g.MemberCount
		}
		emb := core.NewNoriEmbed("Logs • Salida")
		emb.Title = "Miembro salió del servidor"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", m.User.String(), m.User.ID), Inline: true},
			{Name: "Total miembros", Value: fmt.Sprintf("%d", count), Inline: true},
		}
		a.LogGeneral(ctx, m.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.GuildMemberUpdate) {
		if m.BeforeUpdate == nil || m.User == nil {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleLogs) {
			return
		}
		cfg := a.Modules.GetConfig(ctx, m.GuildID, config.ModuleLogs)
		if app.BoolConfig(cfg, "logMemberEvents", true) && m.BeforeUpdate.Nick != m.Nick {
			oldN := m.BeforeUpdate.Nick
			if oldN == "" {
				oldN = "*(sin apodo)*"
			}
			newN := m.Nick
			if newN == "" {
				newN = "*(sin apodo)*"
			}
			emb := core.NewNoriEmbed("Logs • Apodo")
			emb.Title = "Cambio de apodo"
			emb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", m.User.String(), m.User.ID), Inline: true},
				{Name: "Antes", Value: oldN, Inline: true},
				{Name: "Después", Value: newN, Inline: true},
			}
			a.LogGeneral(ctx, m.GuildID, emb)
		}
		if app.BoolConfig(cfg, "logRoleEvents", true) {
			oldSet := make(map[string]bool)
			newSet := make(map[string]bool)
			for _, r := range m.BeforeUpdate.Roles {
				oldSet[r] = true
			}
			for _, r := range m.Roles {
				newSet[r] = true
			}
			var added, removed []string
			for _, r := range m.Roles {
				if !oldSet[r] {
					added = append(added, "<@&"+r+">")
				}
			}
			for _, r := range m.BeforeUpdate.Roles {
				if !newSet[r] {
					removed = append(removed, "<@&"+r+">")
				}
			}
			if len(added) > 0 || len(removed) > 0 {
				emb := core.NewNoriEmbed("Logs • Roles de miembro")
				emb.Title = "Actualización de roles"
				emb.Fields = []*discordgo.MessageEmbedField{
					{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", m.User.String(), m.User.ID)},
				}
				if len(added) > 0 {
					emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{Name: "Añadidos", Value: strings.Join(added, ", ")})
				}
				if len(removed) > 0 {
					emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{Name: "Quitados", Value: strings.Join(removed, ", ")})
				}
				a.LogGeneral(ctx, m.GuildID, emb)
			}
		}
	})

	a.Session.AddHandler(func(_ *discordgo.Session, r *discordgo.GuildRoleCreate) {
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, r.GuildID, config.ModuleLogs) || !app.BoolConfig(a.Modules.GetConfig(ctx, r.GuildID, config.ModuleLogs), "logRoleEvents", true) {
			return
		}
		emb := core.NewNoriEmbed("Logs • Rol creado")
		emb.Title = "Rol creado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Rol", Value: fmt.Sprintf("%s (<@&%s>)", r.Role.Name, r.Role.ID), Inline: true},
			{Name: "ID", Value: r.Role.ID, Inline: true},
		}
		a.LogGeneral(ctx, r.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, r *discordgo.GuildRoleDelete) {
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, r.GuildID, config.ModuleLogs) || !app.BoolConfig(a.Modules.GetConfig(ctx, r.GuildID, config.ModuleLogs), "logRoleEvents", true) {
			return
		}
		emb := core.NewNoriEmbed("Logs • Rol eliminado")
		emb.Title = "Rol eliminado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "ID", Value: r.RoleID, Inline: true},
		}
		a.LogGeneral(ctx, r.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, ch *discordgo.ChannelCreate) {
		if ch.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, ch.GuildID, config.ModuleLogs) || !app.BoolConfig(a.Modules.GetConfig(ctx, ch.GuildID, config.ModuleLogs), "logChannelEvents", true) {
			return
		}
		emb := core.NewNoriEmbed("Logs • Canal creado")
		emb.Title = "Canal creado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: fmt.Sprintf("<#%s> (%s)", ch.ID, ch.Name), Inline: true},
			{Name: "ID", Value: ch.ID, Inline: true},
		}
		a.LogGeneral(ctx, ch.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, ch *discordgo.ChannelDelete) {
		if ch.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, ch.GuildID, config.ModuleLogs) || !app.BoolConfig(a.Modules.GetConfig(ctx, ch.GuildID, config.ModuleLogs), "logChannelEvents", true) {
			return
		}
		emb := core.NewNoriEmbed("Logs • Canal eliminado")
		emb.Title = "Canal eliminado"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Nombre", Value: ch.Name, Inline: true},
			{Name: "ID", Value: ch.ID, Inline: true},
		}
		a.LogGeneral(ctx, ch.GuildID, emb)
	})

	a.Session.AddHandler(func(_ *discordgo.Session, vs *discordgo.VoiceStateUpdate) {
		if vs.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, vs.GuildID, config.ModuleLogs) || !app.BoolConfig(a.Modules.GetConfig(ctx, vs.GuildID, config.ModuleLogs), "logVoiceEvents", true) {
			return
		}
		if vs.Member != nil && vs.Member.User != nil && vs.Member.User.Bot {
			return
		}
		oldCh := ""
		if vs.BeforeUpdate != nil {
			oldCh = vs.BeforeUpdate.ChannelID
		}
		newCh := vs.ChannelID
		if oldCh == "" && newCh != "" {
			emb := core.NewNoriEmbed("Logs • Voz")
			emb.Title = "Entrada a canal de voz"
			emb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: "<@" + vs.UserID + ">", Inline: true},
				{Name: "Canal", Value: "<#" + newCh + ">", Inline: true},
			}
			a.LogGeneral(ctx, vs.GuildID, emb)
		} else if oldCh != "" && newCh == "" {
			emb := core.NewNoriEmbed("Logs • Voz")
			emb.Title = "Salida de canal de voz"
			emb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: "<@" + vs.UserID + ">", Inline: true},
				{Name: "Canal", Value: "<#" + oldCh + ">", Inline: true},
			}
			a.LogGeneral(ctx, vs.GuildID, emb)
		} else if oldCh != "" && newCh != "" && oldCh != newCh {
			emb := core.NewNoriEmbed("Logs • Voz")
			emb.Title = "Cambio de canal de voz"
			emb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: "<@" + vs.UserID + ">", Inline: true},
				{Name: "Desde", Value: "<#" + oldCh + ">", Inline: true},
				{Name: "Hacia", Value: "<#" + newCh + ">", Inline: true},
			}
			a.LogGeneral(ctx, vs.GuildID, emb)
		}
	})
}
