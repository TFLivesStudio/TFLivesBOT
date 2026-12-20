package rules

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

const MaxEmbedDesc = 3900

var sectionSplitRe = regexp.MustCompile(`\n##\s+`)

func SplitMarkdownForEmbeds(markdown string, maxChunk int) []string {
	if maxChunk <= 0 {
		maxChunk = MaxEmbedDesc
	}
	cleaned := strings.TrimSpace(markdown)
	if cleaned == "" {
		return nil
	}
	if len(cleaned) <= maxChunk {
		return []string{cleaned}
	}

	// Dividir respetando encabezados `## `
	idxs := sectionSplitRe.FindAllStringIndex(cleaned, -1)
	var sections []string
	start := 0
	for _, idx := range idxs {
		sections = append(sections, cleaned[start:idx[0]])
		start = idx[0] + 1
	}
	sections = append(sections, cleaned[start:])

	var chunks []string
	cur := ""
	for _, sec := range sections {
		if len(sec) > maxChunk {
			if strings.TrimSpace(cur) != "" {
				chunks = append(chunks, strings.TrimSpace(cur))
				cur = ""
			}
			lines := strings.Split(sec, "\n")
			buf := ""
			for _, line := range lines {
				cand := line
				if buf != "" {
					cand = buf + "\n" + line
				}
				if len(cand) > maxChunk {
					if strings.TrimSpace(buf) != "" {
						chunks = append(chunks, strings.TrimSpace(buf))
					}
					if len(line) > maxChunk {
						buf = line[:maxChunk]
					} else {
						buf = line
					}
				} else {
					buf = cand
				}
			}
			if strings.TrimSpace(buf) != "" {
				chunks = append(chunks, strings.TrimSpace(buf))
			}
			continue
		}
		cand := sec
		if cur != "" {
			cand = cur + "\n\n" + sec
		}
		if len(cand) > maxChunk {
			if strings.TrimSpace(cur) != "" {
				chunks = append(chunks, strings.TrimSpace(cur))
			}
			cur = sec
		} else {
			cur = cand
		}
	}
	if strings.TrimSpace(cur) != "" {
		chunks = append(chunks, strings.TrimSpace(cur))
	}
	return chunks
}

func BuildRulesEmbeds(title, markdown string) []*discordgo.MessageEmbed {
	chunks := SplitMarkdownForEmbeds(markdown, MaxEmbedDesc)
	if len(chunks) == 0 {
		return nil
	}
	safeTitle := strings.TrimSpace(title)
	if safeTitle == "" {
		safeTitle = config.DefaultRulesTitle
	}
	if len(safeTitle) > 250 {
		safeTitle = safeTitle[:250]
	}

	out := make([]*discordgo.MessageEmbed, 0, len(chunks))
	for i, chunk := range chunks {
		footer := "Nori • Reglas Oficiales de TFLives"
		if len(chunks) > 1 {
			footer = fmt.Sprintf("Nori • Reglas Oficiales (%d/%d)", i+1, len(chunks))
		}
		emb := core.NewNoriEmbed(footer)
		emb.Description = chunk
		if i == 0 {
			emb.Title = safeTitle
		}
		out = append(out, emb)
	}
	return out
}

func PublishRulesToChannel(ctx context.Context, a *app.Context, guildID, channelOverride string) (string, int, error) {
	settings, err := a.Repo.GetSettings(ctx, guildID)
	if err != nil {
		return "", 0, err
	}
	target := strings.TrimSpace(channelOverride)
	if target == "" && settings.RulesChannelID != nil {
		target = *settings.RulesChannelID
	}
	if target == "" {
		return "", 0, fmt.Errorf("no hay canal de reglas configurado; selecciónalo en el Dashboard o pásalo en `/rules publish`")
	}
	md := settings.RulesMarkdown
	if strings.TrimSpace(md) == "" {
		md = config.DefaultRulesMarkdown
	}
	title := settings.RulesTitle
	if strings.TrimSpace(title) == "" {
		title = config.DefaultRulesTitle
	}
	embeds := BuildRulesEmbeds(title, md)
	if len(embeds) == 0 {
		return "", 0, fmt.Errorf("el contenido de reglas está vacío")
	}
	for _, emb := range embeds {
		if _, err := a.Session.ChannelMessageSendEmbed(target, emb); err != nil {
			return "", 0, fmt.Errorf("no pude enviar reglas a <#%s>: %w", target, err)
		}
	}
	return target, len(embeds), nil
}

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleRules,
		Name:           "Reglas Oficiales (Manual)",
		Description:    "Siempre activo. Pega reglas en Markdown en el Dashboard y publícalas como embed #509efc únicamente de forma manual.",
		DefaultEnabled: true,
		AlwaysActive:   true,
	}
}

func Command() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageGuild)
	return &discordgo.ApplicationCommand{
		Name:                     "rules",
		Description:              "Publica manualmente el embed de reglas oficiales (nunca se envía solo)",
		DefaultMemberPermissions: &perm,
		Options: []*discordgo.ApplicationCommandOption{
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "publish",
				Description: "Publica las reglas guardadas en el Dashboard",
				Options: []*discordgo.ApplicationCommandOption{
					{
						Type:         discordgo.ApplicationCommandOptionChannel,
						Name:         "canal",
						Description:  "Canal destino (por defecto el configurado en el Dashboard)",
						ChannelTypes: []discordgo.ChannelType{discordgo.ChannelTypeGuildText},
					},
				},
			},
		},
	}
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "rules" || i.GuildID == "" {
		return false
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden publicar las reglas del servidor.")
		return true
	}
	a.DeferReply(i, true)
	opts := app.OptionMap(i)
	chID := ""
	if opt, ok := opts["canal"]; ok {
		chID = opt.ChannelValue(a.Session).ID
	}
	target, count, err := PublishRulesToChannel(ctx, a, i.GuildID, chID)
	if err != nil {
		a.EditReply(i, "No pude publicar las reglas: "+err.Error())
		return true
	}
	a.EditReply(i, fmt.Sprintf("¡Listo! Reglas oficiales publicadas correctamente en <#%s> (%d embed/s). 💙", target, count))
	return true
}
