package welcome

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleWelcome,
		Name:           "Bienvenidas con Imagen Custom",
		Description:    "Siempre activo. Genera una tarjeta PNG personalizada por usuario con fondo, fuente y posiciones editables desde el Dashboard.",
		DefaultEnabled: true,
		AlwaysActive:   true,
	}
}

func Command() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageGuild)
	return &discordgo.ApplicationCommand{
		Name:                     "welcome-test",
		Description:              "Envía una vista previa de la tarjeta de bienvenida personalizada",
		DefaultMemberPermissions: &perm,
	}
}

func ParseCardConfig(raw map[string]any, defaults core.ImageCardConfig) core.ImageCardConfig {
	if len(raw) == 0 {
		return defaults
	}
	b, err := json.Marshal(raw)
	if err != nil {
		return defaults
	}
	var parsed core.ImageCardConfig
	if err := json.Unmarshal(b, &parsed); err != nil {
		return defaults
	}
	return core.MergeCardConfig(defaults, &parsed)
}

func SendWelcomeCard(ctx context.Context, a *app.Context, member *discordgo.Member, channelOverride string) (string, error) {
	settings, err := a.Repo.GetSettings(ctx, member.GuildID)
	if err != nil {
		return "", err
	}
	chID := channelOverride
	if chID == "" && settings.WelcomeChannelID != nil {
		chID = *settings.WelcomeChannelID
	}
	if chID == "" {
		return "", fmt.Errorf("no hay canal de bienvenidas configurado en el Dashboard")
	}

	gName, mCount, bCount, bTier := "TFLives", 0, 0, 0
	if g, err := a.Session.State.Guild(member.GuildID); err == nil {
		gName = g.Name
		mCount = g.MemberCount
		bCount = g.PremiumSubscriptionCount
		bTier = int(g.PremiumTier)
	}
	display := member.Nick
	if display == "" && member.User != nil {
		display = member.User.GlobalName
	}
	if display == "" && member.User != nil {
		display = member.User.Username
	}
	avURL := ""
	if member.User != nil {
		avURL = member.User.AvatarURL("256")
	}
	vars := core.CardTemplateVars{
		User:        "<@" + member.User.ID + ">",
		Username:    member.User.Username,
		DisplayName: display,
		Server:      gName,
		MemberCount: mCount,
		BoostCount:  bCount,
		BoostTier:   bTier,
		AvatarURL:   avURL,
	}

	cfg := ParseCardConfig(settings.WelcomeCardConfig, core.DefaultWelcomeCardConfig())
	pngBytes, err := core.RenderCustomCardPNG(cfg, vars)
	if err != nil {
		return "", err
	}
	msgTpl := settings.WelcomeMessageText
	if msgTpl == "" {
		msgTpl = "¡Bienvenido/a {user} a **{server}**! Ahora somos **{memberCount}** miembros. 💙"
	}
	_, err = a.Session.ChannelMessageSendComplex(chID, &discordgo.MessageSend{
		Content: core.InterpolateCardText(msgTpl, vars),
		Files: []*discordgo.File{
			{Name: "bienvenida-" + member.User.ID + ".png", ContentType: "image/png", Reader: bytes.NewReader(pngBytes)},
		},
	})
	return chID, err
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(_ *discordgo.Session, m *discordgo.GuildMemberAdd) {
		ctx := context.Background()
		if _, err := SendWelcomeCard(ctx, a, m.Member, ""); err != nil {
			core.LogDebug("welcome", "Tarjeta de bienvenida omitida: %v", err)
		}
	})
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "welcome-test" || i.GuildID == "" {
		return false
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden probar la tarjeta de bienvenida.")
		return true
	}
	a.DeferReply(i, true)
	i.Member.GuildID = i.GuildID
	chID, err := SendWelcomeCard(ctx, a, i.Member, i.ChannelID)
	if err != nil {
		a.EditReply(i, "No pude enviar la vista previa: "+err.Error())
		return true
	}
	a.EditReply(i, "¡Tarjeta de bienvenida enviada en <#"+chID+">! 💙")
	return true
}
