package core

import (
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/bwmarrin/discordgo"
)

func NewNoriEmbed(footer string) *discordgo.MessageEmbed {
	if footer == "" {
		footer = config.BotName + " • TFLives"
	}
	return &discordgo.MessageEmbed{
		Color:     config.NoriColor,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Footer:    &discordgo.MessageEmbedFooter{Text: footer},
	}
}
