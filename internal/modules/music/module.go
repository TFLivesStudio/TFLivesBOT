package music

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

var (
	queuesMu sync.Mutex
	queues   = make(map[string]*GuildMusicQueue)
)

func getQueue(guildID string) *GuildMusicQueue {
	queuesMu.Lock()
	defer queuesMu.Unlock()
	q, ok := queues[guildID]
	if !ok {
		q = NewGuildMusicQueue()
		queues[guildID] = q
	}
	return q
}

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleMusic,
		Name:           "Módulo de Música",
		Description:    "Cola de reproducción modular lista para VPS con ffmpeg. Desactivado por defecto para cuidar los 256 MB de RAM.",
		DefaultEnabled: false,
	}
}

func Commands() []*discordgo.ApplicationCommand {
	return []*discordgo.ApplicationCommand{
		{
			Name:        "play",
			Description: "Añade una pista a la cola de música (módulo desactivado por defecto)",
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionString, Name: "query", Description: "Nombre o enlace", Required: true},
			},
		},
		{Name: "skip", Description: "Salta la pista actual"},
		{Name: "stop", Description: "Detiene la reproducción y limpia la cola"},
		{Name: "pause", Description: "Pausa la pista actual"},
		{Name: "resume", Description: "Reanuda la pista actual"},
		{Name: "queue", Description: "Muestra la cola de reproducción actual"},
		{Name: "nowplaying", Description: "Muestra la canción que está sonando"},
	}
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	name := i.ApplicationCommandData().Name
	switch name {
	case "play", "skip", "stop", "pause", "resume", "queue", "nowplaying":
	default:
		return false
	}
	if i.GuildID == "" {
		return false
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleMusic) {
		a.ReplyEphemeral(i, "El módulo `music` está desactivado por defecto para cuidar la memoria (256 MB RAM). Puedes activarlo desde el Dashboard cuando migres a un VPS.")
		return true
	}

	q := getQueue(i.GuildID)
	switch name {
	case "play":
		query := strings.TrimSpace(app.OptionMap(i)["query"].StringValue())
		reqBy := "usuario"
		if i.Member != nil && i.Member.User != nil {
			reqBy = i.Member.User.Username
		}
		pos := q.Enqueue(Track{Title: query, URL: query, RequestedBy: reqBy})
		emb := core.NewNoriEmbed("Nori • Música (Cola)")
		if pos == 0 {
			emb.Title = "Reproduciendo ahora (Cola preparada)"
			emb.Description = fmt.Sprintf("**%s**\nPedida por: `%s`\n\n> Nota: la transmisión de audio real requiere `ffmpeg` instalado en tu host.", query, reqBy)
		} else {
			emb.Title = "Añadida a la cola"
			emb.Description = fmt.Sprintf("**%s** (Posición `#%d`)\nPedida por: `%s`", query, pos, reqBy)
		}
		a.ReplyEmbed(i, emb, false)
		return true

	case "skip":
		prev, next := q.Skip()
		if prev == nil {
			a.ReplyEphemeral(i, "No hay nada en la cola para saltar.")
			return true
		}
		if next == nil {
			a.ReplyEphemeral(i, fmt.Sprintf("Se saltó **%s**. La cola quedó vacía.", prev.Title))
			return true
		}
		a.ReplyEphemeral(i, fmt.Sprintf("Se saltó **%s**. Ahora: **%s**.", prev.Title, next.Title))
		return true

	case "stop":
		q.Stop()
		a.ReplyEphemeral(i, "Cola limpiada y reproducción detenida.")
		return true

	case "pause":
		if !q.SetPaused(true) {
			a.ReplyEphemeral(i, "No hay ninguna pista activa.")
			return true
		}
		a.ReplyEphemeral(i, "Reproducción en pausa.")
		return true

	case "resume":
		if !q.SetPaused(false) {
			a.ReplyEphemeral(i, "No hay ninguna pista pausada.")
			return true
		}
		a.ReplyEphemeral(i, "Reproducción reanudada.")
		return true

	case "nowplaying":
		cur, paused, _ := q.Snapshot()
		if cur == nil {
			a.ReplyEphemeral(i, "No hay ninguna pista sonando.")
			return true
		}
		state := "▶️ Reproduciendo"
		if paused {
			state = "⏸️ En pausa"
		}
		emb := core.NewNoriEmbed("Nori • Música")
		emb.Title = state
		emb.Description = fmt.Sprintf("**%s**\nPedida por: `%s`", cur.Title, cur.RequestedBy)
		a.ReplyEmbed(i, emb, false)
		return true

	case "queue":
		cur, paused, upcoming := q.Snapshot()
		if cur == nil && len(upcoming) == 0 {
			a.ReplyEphemeral(i, "La cola está vacía.")
			return true
		}
		var sb strings.Builder
		if cur != nil {
			st := "▶️"
			if paused {
				st = "⏸️"
			}
			sb.WriteString(fmt.Sprintf("%s **Actual:** %s (`%s`)\n\n", st, cur.Title, cur.RequestedBy))
		}
		limit := min(10, len(upcoming))
		for idx := 0; idx < limit; idx++ {
			sb.WriteString(fmt.Sprintf("`#%d` %s (`%s`)\n", idx+1, upcoming[idx].Title, upcoming[idx].RequestedBy))
		}
		if len(upcoming) > limit {
			sb.WriteString(fmt.Sprintf("\n… y %d más.", len(upcoming)-limit))
		}
		emb := core.NewNoriEmbed("Nori • Cola de Música")
		emb.Title = "Cola actual"
		emb.Description = sb.String()
		a.ReplyEmbed(i, emb, false)
		return true
	}
	return false
}
