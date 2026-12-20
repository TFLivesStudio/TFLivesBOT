package roles

import (
	"context"
	"fmt"
	"strings"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

func AutorolesDefinition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleAutoroles,
		Name:           "Autoroles (Botones y al entrar)",
		Description:    "Asigna roles automáticamente al unirse o mediante un panel de botones. Desactivado por defecto.",
		DefaultEnabled: false,
	}
}

func AutoroleCommand() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageRoles)
	return &discordgo.ApplicationCommand{
		Name:                     "autorole",
		Description:              "Configura autoroles al entrar o paneles de botones (módulo desactivado por defecto)",
		DefaultMemberPermissions: &perm,
		Options: []*discordgo.ApplicationCommandOption{
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "add-join",
				Description: "Asigna un rol automáticamente cuando entra un usuario",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionRole, Name: "rol", Description: "Rol a otorgar", Required: true},
				},
			},
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "remove-join",
				Description: "Quita un rol de los autoroles de entrada",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionRole, Name: "rol", Description: "Rol a quitar", Required: true},
				},
			},
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "panel",
				Description: "Publica un panel con botón para autoasignarse un rol",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionRole, Name: "rol", Description: "Rol del botón", Required: true},
					{Type: discordgo.ApplicationCommandOptionString, Name: "etiqueta", Description: "Texto del botón", Required: true},
					{Type: discordgo.ApplicationCommandOptionChannel, Name: "canal", Description: "Canal destino", ChannelTypes: []discordgo.ChannelType{discordgo.ChannelTypeGuildText}},
				},
			},
		},
	}
}

func RegisterAutoroles(a *app.Context) {
	a.Session.AddHandler(func(s *discordgo.Session, m *discordgo.GuildMemberAdd) {
		if m.User == nil || m.User.Bot {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, m.GuildID, config.ModuleAutoroles) {
			return
		}
		list, err := a.Repo.ListAutoroles(ctx, m.GuildID, "join")
		if err != nil {
			return
		}
		for _, item := range list {
			if err := s.GuildMemberRoleAdd(m.GuildID, m.User.ID, item.RoleID); err != nil {
				core.LogWarn("autoroles", "No pude asignar rol %s a %s: %v", item.RoleID, m.User.ID, err)
			}
		}
	})
}

func HandleAutoroleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "autorole" || i.GuildID == "" {
		return false
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleAutoroles) {
		a.ReplyEphemeral(i, "El módulo `autoroles` está desactivado por defecto. Actívalo desde el Dashboard.")
		return true
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden gestionar autoroles.")
		return true
	}
	_, sub := app.SubcommandPath(i)
	opts := app.OptionMap(i)

	switch sub {
	case "add-join":
		role := opts["rol"].RoleValue(a.Session, i.GuildID)
		if role == nil {
			a.ReplyEphemeral(i, "Rol inválido.")
			return true
		}
		if err := a.Repo.AddAutorole(ctx, i.GuildID, role.ID, "join", role.Name, nil); err != nil {
			a.ReplyEphemeral(i, "Error guardando autorol: "+err.Error())
			return true
		}
		a.ReplyEphemeral(i, fmt.Sprintf("Rol <@&%s> añadido como autorol al entrar.", role.ID))
		return true

	case "remove-join":
		role := opts["rol"].RoleValue(a.Session, i.GuildID)
		if role == nil {
			a.ReplyEphemeral(i, "Rol inválido.")
			return true
		}
		if err := a.Repo.RemoveAutorole(ctx, i.GuildID, role.ID, "join"); err != nil {
			a.ReplyEphemeral(i, "Error eliminando autorol: "+err.Error())
			return true
		}
		a.ReplyEphemeral(i, fmt.Sprintf("Rol <@&%s> eliminado de autoroles de entrada.", role.ID))
		return true

	case "panel":
		role := opts["rol"].RoleValue(a.Session, i.GuildID)
		label := strings.TrimSpace(opts["etiqueta"].StringValue())
		if role == nil || label == "" {
			a.ReplyEphemeral(i, "Rol o etiqueta inválidos.")
			return true
		}
		if len(label) > 80 {
			label = label[:80]
		}
		targetCh := i.ChannelID
		if chOpt, ok := opts["canal"]; ok {
			targetCh = chOpt.ChannelValue(a.Session).ID
		}
		emb := core.NewNoriEmbed("Nori • Autoroles")
		emb.Title = "Selección de Rol"
		emb.Description = fmt.Sprintf("Pulsa el botón para obtener o quitar el rol <@&%s>.", role.ID)
		msg, err := a.Session.ChannelMessageSendComplex(targetCh, &discordgo.MessageSend{
			Embeds: []*discordgo.MessageEmbed{emb},
			Components: []discordgo.MessageComponent{
				discordgo.ActionsRow{
					Components: []discordgo.MessageComponent{
						discordgo.Button{
							CustomID: "autorole:toggle:" + role.ID,
							Label:    label,
							Style:    discordgo.PrimaryButton,
						},
					},
				},
			},
		})
		if err != nil {
			a.ReplyEphemeral(i, "No pude enviar el panel de autorol: "+err.Error())
			return true
		}
		_ = a.Repo.AddAutorole(ctx, i.GuildID, role.ID, "panel", label, &msg.ID)
		a.ReplyEphemeral(i, fmt.Sprintf("Panel de autorol publicado en <#%s>.", targetCh))
		return true
	}
	return true
}

func HandleAutoroleComponent(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.Type != discordgo.InteractionMessageComponent || i.GuildID == "" || i.Member == nil || i.Member.User == nil {
		return false
	}
	cid := i.MessageComponentData().CustomID
	if !strings.HasPrefix(cid, "autorole:toggle:") {
		return false
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleAutoroles) {
		a.ReplyEphemeral(i, "El módulo `autoroles` está desactivado.")
		return true
	}
	roleID := strings.TrimPrefix(cid, "autorole:toggle:")
	hasRole := false
	for _, r := range i.Member.Roles {
		if r == roleID {
			hasRole = true
			break
		}
	}
	if hasRole {
		if err := a.Session.GuildMemberRoleRemove(i.GuildID, i.Member.User.ID, roleID); err != nil {
			a.ReplyEphemeral(i, "No pude quitar el rol: "+err.Error())
			return true
		}
		a.ReplyEphemeral(i, fmt.Sprintf("Se te quitó el rol <@&%s>.", roleID))
		return true
	}
	if err := a.Session.GuildMemberRoleAdd(i.GuildID, i.Member.User.ID, roleID); err != nil {
		a.ReplyEphemeral(i, "No pude asignar el rol: "+err.Error())
		return true
	}
	a.ReplyEphemeral(i, fmt.Sprintf("Ahora tienes el rol <@&%s>. 💙", roleID))
	return true
}
