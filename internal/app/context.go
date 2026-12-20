package app

import (
	"context"
	"sync"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/bwmarrin/discordgo"
)

type Context struct {
	Env       *config.EnvConfig
	Session   *discordgo.Session
	Repo      *db.Repository
	Modules   *core.ModuleManager
	StartedAt time.Time

	readyMu sync.RWMutex
	ready   bool
}

func (c *Context) SetReady(v bool) {
	c.readyMu.Lock()
	c.ready = v
	c.readyMu.Unlock()
}

func (c *Context) IsReady() bool {
	c.readyMu.RLock()
	defer c.readyMu.RUnlock()
	return c.ready
}

func (c *Context) IsGuildAdmin(ctx context.Context, guildID string, member *discordgo.Member) bool {
	if member == nil || member.User == nil {
		return false
	}
	if guild, err := c.Session.State.Guild(guildID); err == nil && guild.OwnerID == member.User.ID {
		return true
	}
	if member.Permissions&discordgo.PermissionAdministrator != 0 {
		return true
	}
	settings, err := c.Repo.GetSettings(ctx, guildID)
	if err == nil && settings.AdminRoleID != nil {
		for _, rid := range member.Roles {
			if rid == *settings.AdminRoleID {
				return true
			}
		}
	}
	return false
}

func (c *Context) IsTicketStaff(ctx context.Context, guildID string, member *discordgo.Member) bool {
	if c.IsGuildAdmin(ctx, guildID, member) {
		return true
	}
	settings, err := c.Repo.GetSettings(ctx, guildID)
	if err == nil && settings.TicketRoleID != nil {
		for _, rid := range member.Roles {
			if rid == *settings.TicketRoleID {
				return true
			}
		}
	}
	return false
}

func (c *Context) LogGeneral(ctx context.Context, guildID string, embed *discordgo.MessageEmbed) bool {
	settings, err := c.Repo.GetSettings(ctx, guildID)
	if err != nil || settings.GeneralLogChannelID == nil || *settings.GeneralLogChannelID == "" {
		return false
	}
	_, err = c.Session.ChannelMessageSendEmbed(*settings.GeneralLogChannelID, embed)
	if err != nil {
		core.LogWarn("logs", "Error enviando log general a %s: %v", *settings.GeneralLogChannelID, err)
		return false
	}
	return true
}

func (c *Context) LogTicket(ctx context.Context, guildID string, embed *discordgo.MessageEmbed, files ...*discordgo.File) bool {
	settings, err := c.Repo.GetSettings(ctx, guildID)
	if err != nil || settings.TicketLogChannelID == nil || *settings.TicketLogChannelID == "" {
		return false
	}
	_, err = c.Session.ChannelMessageSendComplex(*settings.TicketLogChannelID, &discordgo.MessageSend{
		Embeds: []*discordgo.MessageEmbed{embed},
		Files:  files,
	})
	if err != nil {
		core.LogWarn("logs", "Error enviando ticket log a %s: %v", *settings.TicketLogChannelID, err)
		return false
	}
	return true
}

func (c *Context) ReplyEphemeral(i *discordgo.InteractionCreate, content string) {
	_ = c.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Content: content,
			Flags:   discordgo.MessageFlagsEphemeral,
		},
	})
}

func (c *Context) ReplyEmbed(i *discordgo.InteractionCreate, embed *discordgo.MessageEmbed, ephemeral bool) {
	var flags discordgo.MessageFlags
	if ephemeral {
		flags = discordgo.MessageFlagsEphemeral
	}
	_ = c.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Embeds: []*discordgo.MessageEmbed{embed},
			Flags:  flags,
		},
	})
}

func (c *Context) DeferReply(i *discordgo.InteractionCreate, ephemeral bool) {
	var flags discordgo.MessageFlags
	if ephemeral {
		flags = discordgo.MessageFlagsEphemeral
	}
	_ = c.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseDeferredChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{Flags: flags},
	})
}

func (c *Context) EditReply(i *discordgo.InteractionCreate, content string) {
	_, _ = c.Session.InteractionResponseEdit(i.Interaction, &discordgo.WebhookEdit{Content: &content})
}

func OptionMap(i *discordgo.InteractionCreate) map[string]*discordgo.ApplicationCommandInteractionDataOption {
	data := i.ApplicationCommandData()
	out := make(map[string]*discordgo.ApplicationCommandInteractionDataOption)
	var walk func(opts []*discordgo.ApplicationCommandInteractionDataOption)
	walk = func(opts []*discordgo.ApplicationCommandInteractionDataOption) {
		for _, opt := range opts {
			out[opt.Name] = opt
			if opt.Type == discordgo.ApplicationCommandOptionSubCommand || opt.Type == discordgo.ApplicationCommandOptionSubCommandGroup {
				walk(opt.Options)
			}
		}
	}
	walk(data.Options)
	return out
}

func SubcommandPath(i *discordgo.InteractionCreate) (group, sub string) {
	opts := i.ApplicationCommandData().Options
	if len(opts) == 0 {
		return "", ""
	}
	if opts[0].Type == discordgo.ApplicationCommandOptionSubCommandGroup {
		group = opts[0].Name
		if len(opts[0].Options) > 0 {
			sub = opts[0].Options[0].Name
		}
		return group, sub
	}
	if opts[0].Type == discordgo.ApplicationCommandOptionSubCommand {
		return "", opts[0].Name
	}
	return "", ""
}

func BoolConfig(cfg map[string]any, key string, def bool) bool {
	if v, ok := cfg[key]; ok {
		if b, ok := v.(bool); ok {
			return b
		}
	}
	return def
}

func IntConfig(cfg map[string]any, key string, def int) int {
	if v, ok := cfg[key]; ok {
		switch n := v.(type) {
		case int:
			return n
		case int64:
			return int(n)
		case float64:
			return int(n)
		}
	}
	return def
}

func StringConfig(cfg map[string]any, key, def string) string {
	if v, ok := cfg[key]; ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return def
}

func StringSliceConfig(cfg map[string]any, key string) []string {
	v, ok := cfg[key]
	if !ok || v == nil {
		return nil
	}
	switch arr := v.(type) {
	case []string:
		return append([]string(nil), arr...)
	case []any:
		out := make([]string, 0, len(arr))
		for _, item := range arr {
			if s, ok := item.(string); ok {
				out = append(out, s)
			}
		}
		return out
	default:
		return nil
	}
}

func Ptr[T any](v T) *T { return &v }
