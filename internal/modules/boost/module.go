package boost

import (
	"bytes"
	"context"
	"fmt"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/welcome"
	"github.com/bwmarrin/discordgo"
)

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleBoost,
		Name:           "Agradecimiento por Boost (Imagen Custom)",
		Description:    "Envía una tarjeta PNG personalizada con su propio fondo, fuente y posiciones cada vez que alguien boostea el servidor.",
		DefaultEnabled: true,
	}
}

func Command() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageGuild)
	return &discordgo.ApplicationCommand{
		Name:                     "boost-test",
		Description:              "Envía una vista previa de la tarjeta de agradecimiento por Server Boost",
		DefaultMemberPermissions: &perm,
	}
}

func SendBoostCard(ctx context.Context, a *app.Context, member *discordgo.Member, channelOverride string) (string, error) {
	settings, err := a.Repo.GetSettings(ctx, member.GuildID)
	if err != nil {
		return "", err
	}
	chID := channelOverride
	if chID == "" && settings.BoostChannelID != nil {
		chID = *settings.BoostChannelID
	}
	if chID == "" {
		return "", fmt.Errorf("no hay canal de Server Boost configurado en el Dashboard")
	}

	gName, mCount, bCount, bTier := "TFLives", 0, 1, 0
	if g, err := a.Session.State.Guild(member.GuildID); err == nil {
		gName = g.Name
		mCount = g.MemberCount
		bCount = max(1, g.PremiumSubscriptionCount)
		bTier = int(g.PremiumTier)
	}
	display := member.Nick
	if display == "" && member.User != nil {
		display = member.User.GlobalName
	}
	if display == "" && member.User != nil {
		display = member.User.Username
	}
	vars := core.CardTemplateVars{
		User:        "<@" + member.User.ID + ">",
		Username:    member.User.Username,
		DisplayName: display,
		Server:      gName,
		MemberCount: mCount,
		BoostCount:  bCount,
		BoostTier:   bTier,
		AvatarURL:   member.User.AvatarURL("256"),
	}

	cfg := welcome.ParseCardConfig(settings.BoostCardConfig, core.DefaultBoostCardConfig())
	pngBytes, err := core.RenderCustomCardPNG(cfg, vars)
	if err != nil {
		return "", err
	}
	msgTpl := settings.BoostMessageText
	if msgTpl == "" {
		msgTpl = "¡Muchas gracias {user} por boostear **{server}**! Ahora sumamos **{boostCount} boosts** (Nivel {boostTier}). 💙🚀"
	}
	_, err = a.Session.ChannelMessageSendComplex(chID, &discordgo.MessageSend{
		Content: core.InterpolateCardText(msgTpl, vars),
		Files: []*discordgo.File{
			{Name: "boost-" + member.User.ID + ".png", ContentType: "image/png", Reader: bytes.NewReader(pngBytes)},
		},
	})
	return chID, err
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.GuildMemberUpdate) {
		if m.BeforeUpdate == nil || m.BeforeUpdate.PremiumSince != nil || m.PremiumSince == nil {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleBoost) {
			return
		}
		if _, err := SendBoostCard(ctx, a, m.Member, ""); err != nil {
			core.LogWarn("boost", "Error enviando tarjeta de boost: %v", err)
		}
	})
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "boost-test" || i.GuildID == "" {
		return false
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden probar la tarjeta de boost.")
		return true
	}
	a.DeferReply(i, true)
	i.Member.GuildID = i.GuildID
	chID, err := SendBoostCard(ctx, a, i.Member, i.ChannelID)
	if err != nil {
		a.EditReply(i, "No pude enviar la vista previa: "+err.Error())
		return true
	}
	a.EditReply(i, "¡Tarjeta de boost enviada en <#"+chID+">! 🚀💙")
	return true
}
