package tickets

import (
	"bytes"
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/TFLivesStudio/TFLivesBOT/internal/modules/assistant"
	"github.com/bwmarrin/discordgo"
)

// BuildOpenTicketButtons creates ONLY: Reclamar, Añadir usuario, Quitar usuario, Cerrar (NO rename button).
func BuildOpenTicketButtons(claimed bool) []discordgo.MessageComponent {
	label := "Reclamar"
	if claimed {
		label = "Reclamado"
	}
	return []discordgo.MessageComponent{
		discordgo.ActionsRow{
			Components: []discordgo.MessageComponent{
				discordgo.Button{CustomID: "ticket:btn:claim", Label: label, Emoji: &discordgo.ComponentEmoji{Name: "🙋"}, Style: discordgo.PrimaryButton, Disabled: claimed},
				discordgo.Button{CustomID: "ticket:btn:adduser", Label: "Añadir usuario", Emoji: &discordgo.ComponentEmoji{Name: "➕"}, Style: discordgo.SecondaryButton},
				discordgo.Button{CustomID: "ticket:btn:removeuser", Label: "Quitar usuario", Emoji: &discordgo.ComponentEmoji{Name: "➖"}, Style: discordgo.SecondaryButton},
				discordgo.Button{CustomID: "ticket:btn:close", Label: "Cerrar", Emoji: &discordgo.ComponentEmoji{Name: "🔒"}, Style: discordgo.DangerButton},
			},
		},
	}
}

func BuildClosedTicketButtons() []discordgo.MessageComponent {
	return []discordgo.MessageComponent{
		discordgo.ActionsRow{
			Components: []discordgo.MessageComponent{
				discordgo.Button{CustomID: "ticket:btn:reopen", Label: "Reabrir", Emoji: &discordgo.ComponentEmoji{Name: "🔓"}, Style: discordgo.SuccessButton},
				discordgo.Button{CustomID: "ticket:btn:delete", Label: "Eliminar canal", Emoji: &discordgo.ComponentEmoji{Name: "🗑️"}, Style: discordgo.DangerButton},
			},
		},
	}
}

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleTickets,
		Name:           "Sistema de Tickets",
		Description:    "Panel único con 5 categorías, modals, máx. 3 por usuario, primera atención automática de Nori, transcripción HTML y tickets logs separados.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"maxOpenPerUser":        config.MaxOpenTicketsUser,
			"maxTranscriptMessages": 500,
		},
	}
}

func Commands() []*discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageGuild)
	return []*discordgo.ApplicationCommand{
		{
			Name: "ticket-panel", Description: "Envía el panel único de tickets con las 5 categorías", DefaultMemberPermissions: &perm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionChannel, Name: "canal", Description: "Canal destino", ChannelTypes: []discordgo.ChannelType{discordgo.ChannelTypeGuildText}},
			},
		},
		{
			Name: "ticket", Description: "Atajos rápidos para gestionar el ticket actual",
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "claim", Description: "Reclama el ticket actual (staff)"},
				{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "add", Description: "Añade un usuario externo (solo permisos de canal)", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true}}},
				{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "remove", Description: "Quita un usuario externo del canal", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true}}},
				{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "close", Description: "Abre el modal para cerrar este ticket"},
			},
		},
	}
}

func PublishTicketPanelToChannel(ctx context.Context, a *app.Context, guildID, channelID string) error {
	_ = guildID
	opts := make([]discordgo.SelectMenuOption, 0, len(config.TicketCategories))
	lines := make([]string, 0, len(config.TicketCategories))
	for _, cat := range config.TicketCategories {
		opts = append(opts, discordgo.SelectMenuOption{
			Label:       cat.LabelEs,
			Description: cat.DescriptionEs,
			Value:       string(cat.Key),
			Emoji:       &discordgo.ComponentEmoji{Name: cat.Emoji},
		})
		lines = append(lines, fmt.Sprintf("%s **%s** — %s", cat.Emoji, cat.LabelEs, cat.DescriptionEs))
	}
	emb := core.NewNoriEmbed("Nori • Centro de Soporte")
	emb.Title = "Soporte de TFLives — Abrir Ticket"
	emb.Description = fmt.Sprintf("¡Hola! Soy **Nori** 💙 Selecciona una categoría en el menú inferior para crear tu ticket.\n\n%s\n\nPuedes tener hasta **%d tickets abiertos** simultáneamente. Por favor no abras dos por el mismo problema.",
		strings.Join(lines, "\n"), config.MaxOpenTicketsUser)

	_, err := a.Session.ChannelMessageSendComplex(channelID, &discordgo.MessageSend{
		Embeds: []*discordgo.MessageEmbed{emb},
		Components: []discordgo.MessageComponent{
			discordgo.ActionsRow{
				Components: []discordgo.MessageComponent{
					discordgo.SelectMenu{
						CustomID:    "ticket:select:category",
						Placeholder: "Selecciona una categoría para abrir un ticket...",
						Options:     opts,
					},
				},
			},
		},
	})
	return err
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	cmd := i.ApplicationCommandData().Name
	if (cmd != "ticket-panel" && cmd != "ticket") || i.GuildID == "" {
		return false
	}
	if cmd == "ticket-panel" {
		if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
			a.ReplyEphemeral(i, "Solo administradores pueden publicar el panel de tickets.")
			return true
		}
		if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleTickets) {
			a.ReplyEphemeral(i, "El módulo de tickets está desactivado actualmente.")
			return true
		}
		chID := i.ChannelID
		if opt, ok := app.OptionMap(i)["canal"]; ok {
			chID = opt.ChannelValue(a.Session).ID
		}
		if err := PublishTicketPanelToChannel(ctx, a, i.GuildID, chID); err != nil {
			a.ReplyEphemeral(i, "Error publicando el panel: "+err.Error())
			return true
		}
		a.ReplyEphemeral(i, "Panel de tickets publicado en <#"+chID+">.")
		return true
	}

	_, sub := app.SubcommandPath(i)
	opts := app.OptionMap(i)
	row, _ := a.Repo.GetTicketByChannel(ctx, i.ChannelID)
	if row == nil {
		a.ReplyEphemeral(i, "Este comando solo funciona dentro de un canal de ticket activo.")
		return true
	}
	isStaff := a.IsTicketStaff(ctx, i.GuildID, i.Member)
	padded := fmt.Sprintf("%04d", row.TicketNumber)
	userID := i.Member.User.ID

	switch sub {
	case "claim":
		if !isStaff {
			a.ReplyEphemeral(i, "Solo el staff autorizado puede reclamar tickets.")
			return true
		}
		_ = a.Repo.ClaimTicket(ctx, row.ID, userID)
		logEmb := core.NewNoriEmbed("Tickets Logs • Reclamo")
		logEmb.Title = "Ticket #" + padded + " reclamado"
		logEmb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: "<#" + row.ChannelID + ">", Inline: true},
			{Name: "Atendido por", Value: "<@" + userID + ">", Inline: true},
		}
		a.LogTicket(ctx, i.GuildID, logEmb)
		_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
			Type: discordgo.InteractionResponseChannelMessageWithSource,
			Data: &discordgo.InteractionResponseData{Content: "🙋 Este ticket ha sido reclamado por <@" + userID + ">."},
		})
	case "add":
		if !isStaff {
			a.ReplyEphemeral(i, "Solo el staff puede añadir usuarios.")
			return true
		}
		target := opts["usuario"].UserValue(a.Session)
		allow := int64(discordgo.PermissionViewChannel | discordgo.PermissionSendMessages | discordgo.PermissionReadMessageHistory | discordgo.PermissionAttachFiles)
		_ = a.Session.ChannelPermissionSet(i.ChannelID, target.ID, discordgo.PermissionOverwriteTypeMember, allow, 0)
		next := appendUnique(row.AddedUserIDs, target.ID)
		_ = a.Repo.UpdateTicketAddedUsers(ctx, row.ID, next)
		logEmb := core.NewNoriEmbed("Tickets Logs • Usuario añadido")
		logEmb.Title = "Ticket #" + padded + " — Usuario añadido"
		logEmb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: "<#" + row.ChannelID + ">", Inline: true},
			{Name: "Usuario", Value: "<@" + target.ID + ">", Inline: true},
			{Name: "Por", Value: "<@" + userID + ">", Inline: true},
		}
		a.LogTicket(ctx, i.GuildID, logEmb)
		_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
			Type: discordgo.InteractionResponseChannelMessageWithSource,
			Data: &discordgo.InteractionResponseData{Content: fmt.Sprintf("➕ <@%s> añadió a <@%s> (solo permisos de canal).", userID, target.ID)},
		})
	case "remove":
		if !isStaff {
			a.ReplyEphemeral(i, "Solo el staff puede quitar usuarios.")
			return true
		}
		target := opts["usuario"].UserValue(a.Session)
		if target.ID == row.CreatorID {
			a.ReplyEphemeral(i, "No puedes quitar al creador del ticket.")
			return true
		}
		_ = a.Session.ChannelPermissionDelete(i.ChannelID, target.ID)
		next := removeString(row.AddedUserIDs, target.ID)
		_ = a.Repo.UpdateTicketAddedUsers(ctx, row.ID, next)
		logEmb := core.NewNoriEmbed("Tickets Logs • Usuario quitado")
		logEmb.Title = "Ticket #" + padded + " — Usuario quitado"
		logEmb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: "<#" + row.ChannelID + ">", Inline: true},
			{Name: "Usuario", Value: "<@" + target.ID + ">", Inline: true},
			{Name: "Por", Value: "<@" + userID + ">", Inline: true},
		}
		a.LogTicket(ctx, i.GuildID, logEmb)
		_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
			Type: discordgo.InteractionResponseChannelMessageWithSource,
			Data: &discordgo.InteractionResponseData{Content: fmt.Sprintf("➖ <@%s> quitó a <@%s> de este ticket.", userID, target.ID)},
		})
	case "close":
		if !isStaff && userID != row.CreatorID {
			a.ReplyEphemeral(i, "Solo el creador o el staff pueden cerrar este ticket.")
			return true
		}
		showCloseModal(a, i, padded)
	}
	return true
}

func showCloseModal(a *app.Context, i *discordgo.InteractionCreate, padded string) {
	_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseModal,
		Data: &discordgo.InteractionResponseData{
			CustomID: "ticket:close:confirm",
			Title:    "Confirmar cierre — Ticket #" + padded,
			Components: []discordgo.MessageComponent{
				discordgo.ActionsRow{
					Components: []discordgo.MessageComponent{
						discordgo.TextInput{
							CustomID:    "reason",
							Label:       "Motivo de cierre",
							Placeholder: "Ej: Consulta resuelta, inactividad, etc.",
							Style:       discordgo.TextInputParagraph,
							Required:    true,
							MaxLength:   500,
						},
					},
				},
			},
		},
	})
}

func modalValues(i *discordgo.InteractionCreate) map[string]string {
	out := make(map[string]string)
	for _, row := range i.ModalSubmitData().Components {
		if ar, ok := row.(*discordgo.ActionsRow); ok {
			for _, c := range ar.Components {
				if ti, ok := c.(*discordgo.TextInput); ok {
					out[ti.CustomID] = strings.TrimSpace(ti.Value)
				}
			}
		}
	}
	return out
}

func HandleComponent(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.GuildID == "" {
		return false
	}

	if i.Type == discordgo.InteractionMessageComponent {
		data := i.MessageComponentData()
		if data.CustomID == "ticket:select:category" {
			if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleTickets) {
				a.ReplyEphemeral(i, "El sistema de tickets está desactivado temporalmente.")
				return true
			}
			openCount, _ := a.Repo.CountUserOpenTickets(ctx, i.GuildID, i.Member.User.ID)
			if openCount >= config.MaxOpenTicketsUser {
				a.ReplyEphemeral(i, fmt.Sprintf("Ya tienes **%d/%d tickets abiertos**. Cierra alguno antes de abrir uno nuevo.", openCount, config.MaxOpenTicketsUser))
				return true
			}
			catKey := config.TicketCategoryKey(data.Values[0])
			_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
				Type: discordgo.InteractionResponseModal,
				Data: BuildCategoryModal(catKey),
			})
			return true
		}

		if strings.HasPrefix(data.CustomID, "ticket:btn:") {
			action := strings.TrimPrefix(data.CustomID, "ticket:btn:")
			row, _ := a.Repo.GetTicketByChannel(ctx, i.ChannelID)
			if row == nil {
				a.ReplyEphemeral(i, "Este canal no corresponde a un ticket registrado.")
				return true
			}
			settings, _ := a.Repo.GetSettings(ctx, i.GuildID)
			isStaff := a.IsTicketStaff(ctx, i.GuildID, i.Member)
			padded := fmt.Sprintf("%04d", row.TicketNumber)
			uid := i.Member.User.ID

			switch action {
			case "pingstaff":
				mention := "el equipo de soporte"
				allowed := &discordgo.MessageAllowedMentions{}
				if settings != nil && settings.TicketRoleID != nil && *settings.TicketRoleID != "" {
					mention = "<@&" + *settings.TicketRoleID + ">"
					allowed.Roles = []string{*settings.TicketRoleID}
				}
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseChannelMessageWithSource,
					Data: &discordgo.InteractionResponseData{
						Content:         fmt.Sprintf("🔔 Avisando a %s, <@%s> necesita atención personalizada en este ticket.", mention, uid),
						AllowedMentions: allowed,
					},
				})
			case "claim":
				if !isStaff {
					a.ReplyEphemeral(i, "Solo el staff autorizado de tickets puede reclamar este ticket.")
					return true
				}
				_ = a.Repo.ClaimTicket(ctx, row.ID, uid)
				var embeds []*discordgo.MessageEmbed
				if i.Message != nil && len(i.Message.Embeds) > 0 {
					emb := *i.Message.Embeds[0]
					emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{Name: "Atendido por", Value: "<@" + uid + ">", Inline: true})
					embeds = []*discordgo.MessageEmbed{&emb}
				}
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseUpdateMessage,
					Data: &discordgo.InteractionResponseData{
						Embeds:     embeds,
						Components: BuildOpenTicketButtons(true),
					},
				})
				_, _ = a.Session.ChannelMessageSend(i.ChannelID, "🙋 Este ticket ha sido reclamado por <@"+uid+">.")
				logEmb := core.NewNoriEmbed("Tickets Logs • Reclamo")
				logEmb.Title = "Ticket #" + padded + " reclamado"
				logEmb.Fields = []*discordgo.MessageEmbedField{
					{Name: "Canal", Value: "<#" + row.ChannelID + ">", Inline: true},
					{Name: "Atendido por", Value: fmt.Sprintf("%s (<@%s>)", i.Member.User.String(), uid), Inline: true},
				}
				a.LogTicket(ctx, i.GuildID, logEmb)
			case "adduser":
				if !isStaff {
					a.ReplyEphemeral(i, "Solo el staff puede añadir usuarios al ticket.")
					return true
				}
				minV := 1
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseChannelMessageWithSource,
					Data: &discordgo.InteractionResponseData{
						Content: "Selecciona a quién añadir. **Solo se le darán permisos en este canal (NO se le asignará el rol de tickets).**",
						Flags:   discordgo.MessageFlagsEphemeral,
						Components: []discordgo.MessageComponent{
							discordgo.ActionsRow{Components: []discordgo.MessageComponent{
								discordgo.SelectMenu{MenuType: discordgo.UserSelectMenu, CustomID: "ticket:user:add", Placeholder: "Selecciona usuario...", MinValues: &minV, MaxValues: 1},
							}},
						},
					},
				})
			case "removeuser":
				if !isStaff {
					a.ReplyEphemeral(i, "Solo el staff puede quitar usuarios del ticket.")
					return true
				}
				minV := 1
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseChannelMessageWithSource,
					Data: &discordgo.InteractionResponseData{
						Content: "Selecciona el usuario al que deseas quitar acceso a este canal:",
						Flags:   discordgo.MessageFlagsEphemeral,
						Components: []discordgo.MessageComponent{
							discordgo.ActionsRow{Components: []discordgo.MessageComponent{
								discordgo.SelectMenu{MenuType: discordgo.UserSelectMenu, CustomID: "ticket:user:remove", Placeholder: "Selecciona usuario...", MinValues: &minV, MaxValues: 1},
							}},
						},
					},
				})
			case "close":
				if !isStaff && uid != row.CreatorID {
					a.ReplyEphemeral(i, "Solo el creador del ticket o el staff pueden cerrarlo.")
					return true
				}
				showCloseModal(a, i, padded)
			case "reopen":
				if !isStaff {
					a.ReplyEphemeral(i, "Solo el staff puede reabrir tickets.")
					return true
				}
				allow := int64(discordgo.PermissionViewChannel | discordgo.PermissionSendMessages | discordgo.PermissionReadMessageHistory | discordgo.PermissionAttachFiles)
				_ = a.Session.ChannelPermissionSet(i.ChannelID, row.CreatorID, discordgo.PermissionOverwriteTypeMember, allow, 0)
				_ = a.Repo.ReopenTicket(ctx, row.ID)
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseUpdateMessage,
					Data: &discordgo.InteractionResponseData{Components: []discordgo.MessageComponent{}},
				})
				_, _ = a.Session.ChannelMessageSendComplex(i.ChannelID, &discordgo.MessageSend{
					Content:    "🔓 Ticket reabierto por <@" + uid + ">.",
					Components: BuildOpenTicketButtons(row.ClaimedBy != nil && *row.ClaimedBy != ""),
				})
				logEmb := core.NewNoriEmbed("Tickets Logs • Reapertura")
				logEmb.Title = "Ticket #" + padded + " reabierto"
				logEmb.Fields = []*discordgo.MessageEmbedField{
					{Name: "Canal", Value: "<#" + row.ChannelID + ">", Inline: true},
					{Name: "Reabierto por", Value: "<@" + uid + ">", Inline: true},
				}
				a.LogTicket(ctx, i.GuildID, logEmb)
			case "delete":
				if !isStaff {
					a.ReplyEphemeral(i, "Solo el staff puede eliminar el canal del ticket.")
					return true
				}
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseChannelMessageWithSource,
					Data: &discordgo.InteractionResponseData{Content: "🗑️ Eliminando este canal de ticket en 3 segundos..."},
				})
				go func(chID string) {
					time.Sleep(3 * time.Second)
					_, _ = a.Session.ChannelDelete(chID)
				}(i.ChannelID)
			}
			return true
		}

		if data.CustomID == "ticket:user:add" || data.CustomID == "ticket:user:remove" {
			targetID := data.Values[0]
			row, _ := a.Repo.GetTicketByChannel(ctx, i.ChannelID)
			if row == nil {
				a.ReplyEphemeral(i, "Ticket no encontrado.")
				return true
			}
			padded := fmt.Sprintf("%04d", row.TicketNumber)
			uid := i.Member.User.ID
			if data.CustomID == "ticket:user:add" {
				allow := int64(discordgo.PermissionViewChannel | discordgo.PermissionSendMessages | discordgo.PermissionReadMessageHistory | discordgo.PermissionAttachFiles)
				_ = a.Session.ChannelPermissionSet(i.ChannelID, targetID, discordgo.PermissionOverwriteTypeMember, allow, 0)
				_ = a.Repo.UpdateTicketAddedUsers(ctx, row.ID, appendUnique(row.AddedUserIDs, targetID))
				a.ReplyEphemeral(i, fmt.Sprintf("✅ <@%s> añadido a este canal (sin modificar sus roles).", targetID))
				_, _ = a.Session.ChannelMessageSend(i.ChannelID, fmt.Sprintf("➕ <@%s> añadió a <@%s> a este ticket.", uid, targetID))
				logEmb := core.NewNoriEmbed("Tickets Logs • Usuario añadido")
				logEmb.Title = "Ticket #" + padded + " — Usuario añadido"
				logEmb.Fields = []*discordgo.MessageEmbedField{
					{Name: "Canal", Value: "<#" + i.ChannelID + ">", Inline: true},
					{Name: "Usuario", Value: "<@" + targetID + ">", Inline: true},
					{Name: "Por", Value: "<@" + uid + ">", Inline: true},
				}
				a.LogTicket(ctx, i.GuildID, logEmb)
			} else {
				if targetID == row.CreatorID {
					a.ReplyEphemeral(i, "No puedes quitar al creador del ticket de su propio canal.")
					return true
				}
				_ = a.Session.ChannelPermissionDelete(i.ChannelID, targetID)
				_ = a.Repo.UpdateTicketAddedUsers(ctx, row.ID, removeString(row.AddedUserIDs, targetID))
				a.ReplyEphemeral(i, fmt.Sprintf("✅ Se retiró el acceso de <@%s> a este canal.", targetID))
				_, _ = a.Session.ChannelMessageSend(i.ChannelID, fmt.Sprintf("➖ <@%s> quitó a <@%s> de este ticket.", uid, targetID))
				logEmb := core.NewNoriEmbed("Tickets Logs • Usuario quitado")
				logEmb.Title = "Ticket #" + padded + " — Usuario quitado"
				logEmb.Fields = []*discordgo.MessageEmbedField{
					{Name: "Canal", Value: "<#" + i.ChannelID + ">", Inline: true},
					{Name: "Usuario", Value: "<@" + targetID + ">", Inline: true},
					{Name: "Por", Value: "<@" + uid + ">", Inline: true},
				}
				a.LogTicket(ctx, i.GuildID, logEmb)
			}
			return true
		}
		return false
	}

	if i.Type == discordgo.InteractionModalSubmit {
		cid := i.ModalSubmitData().CustomID
		if strings.HasPrefix(cid, "ticket:modal:") {
			catKey := config.TicketCategoryKey(strings.TrimPrefix(cid, "ticket:modal:"))
			meta := config.GetTicketCategoryMeta(string(catKey))
			a.DeferReply(i, true)
			uid := i.Member.User.ID
			openCount, _ := a.Repo.CountUserOpenTickets(ctx, i.GuildID, uid)
			if openCount >= config.MaxOpenTicketsUser {
				a.EditReply(i, fmt.Sprintf("Ya tienes **%d/%d tickets abiertos**. Cierra alguno antes de abrir otro.", openCount, config.MaxOpenTicketsUser))
				return true
			}
			settings, _ := a.Repo.GetSettings(ctx, i.GuildID)
			ticketNum, _ := a.Repo.NextTicketNumber(ctx, i.GuildID)
			padded := fmt.Sprintf("%04d", ticketNum)

			values := modalValues(i)
			formData := make(map[string]string)
			var combinedParts []string
			for _, f := range ModalFieldsByCategory[catKey] {
				if v := values[f.ID]; v != "" {
					formData[f.Label] = v
					combinedParts = append(combinedParts, v)
				}
			}

			allowUser := int64(discordgo.PermissionViewChannel | discordgo.PermissionSendMessages | discordgo.PermissionReadMessageHistory | discordgo.PermissionAttachFiles | discordgo.PermissionEmbedLinks)
			overwrites := []*discordgo.PermissionOverwrite{
				{ID: i.GuildID, Type: discordgo.PermissionOverwriteTypeRole, Deny: discordgo.PermissionViewChannel},
				{ID: uid, Type: discordgo.PermissionOverwriteTypeMember, Allow: allowUser},
			}
			if a.Session.State.User != nil {
				overwrites = append(overwrites, &discordgo.PermissionOverwrite{
					ID: a.Session.State.User.ID, Type: discordgo.PermissionOverwriteTypeMember,
					Allow: allowUser | discordgo.PermissionManageChannels,
				})
			}
			if settings != nil && settings.TicketRoleID != nil && *settings.TicketRoleID != "" {
				overwrites = append(overwrites, &discordgo.PermissionOverwrite{
					ID: *settings.TicketRoleID, Type: discordgo.PermissionOverwriteTypeRole, Allow: allowUser,
				})
			}
			if settings != nil && settings.AdminRoleID != nil && *settings.AdminRoleID != "" {
				if settings.TicketRoleID == nil || *settings.AdminRoleID != *settings.TicketRoleID {
					overwrites = append(overwrites, &discordgo.PermissionOverwrite{
						ID: *settings.AdminRoleID, Type: discordgo.PermissionOverwriteTypeRole, Allow: allowUser | discordgo.PermissionManageChannels,
					})
				}
			}

			parentID := ""
			if settings != nil && settings.TicketCategoryID != nil {
				parentID = *settings.TicketCategoryID
			}
			ch, err := a.Session.GuildChannelCreateComplex(i.GuildID, discordgo.GuildChannelCreateData{
				Name:                 fmt.Sprintf("ticket-%s-%s", padded, catKey),
				Type:                 discordgo.ChannelTypeGuildText,
				ParentID:             parentID,
				Topic:                fmt.Sprintf("Ticket #%s | %s | Creador: %s", padded, meta.LabelEs, i.Member.User.String()),
				PermissionOverwrites: overwrites,
			})
			if err != nil {
				a.EditReply(i, "No pude crear el canal de ticket: "+err.Error())
				return true
			}

			_ = a.Repo.CreateTicket(ctx, db.TicketRecord{
				GuildID: i.GuildID, ChannelID: ch.ID, TicketNumber: ticketNum,
				CreatorID: uid, Category: string(catKey), AddedUserIDs: []string{}, FormData: formData,
			})

			formEmb := core.NewNoriEmbed(fmt.Sprintf("Ticket #%s • %s", padded, meta.LabelEs))
			formEmb.Title = fmt.Sprintf("%s %s — #%s", meta.Emoji, meta.LabelEs, padded)
			formEmb.Description = "Ticket abierto por <@" + uid + ">."
			for k, v := range formData {
				if len(v) > 1000 {
					v = v[:1000]
				}
				formEmb.Fields = append(formEmb.Fields, &discordgo.MessageEmbedField{Name: k, Value: v})
			}
			_, _ = a.Session.ChannelMessageSendComplex(ch.ID, &discordgo.MessageSend{
				Content:    "<@" + uid + ">",
				Embeds:     []*discordgo.MessageEmbed{formEmb},
				Components: BuildOpenTicketButtons(false),
			})

			// Primera atención automática de Nori
			combined := strings.Join(combinedParts, " ")
			defLang := "es"
			if settings != nil && settings.DefaultLanguage == "en" {
				defLang = "en"
			}
			lang := core.DetectLanguage(combined, defLang)
			respRows, _ := a.Repo.ListNoriResponses(ctx, i.GuildID, true)
			noriRes := assistant.GenerateReply(ctx, assistant.GenerateInput{
				Text: combined, ChannelID: ch.ID, DefaultLang: lang, CategoryHint: string(catKey),
				Responses: assistant.ConvertResponses(respRows),
			})

			roleMention := "el equipo de soporte"
			allowed := &discordgo.MessageAllowedMentions{}
			if settings != nil && settings.TicketRoleID != nil && *settings.TicketRoleID != "" {
				roleMention = "<@&" + *settings.TicketRoleID + ">"
				allowed.Roles = []string{*settings.TicketRoleID}
			}

			if meta.AlwaysPingStaff || !noriRes.Matched || noriRes.Source == "fallback" {
				txt := fmt.Sprintf("¡Hola <@%s>! Soy **Nori** 💙 He recibido tu ticket de **%s**. Avisaré enseguida a %s para que te atiendan lo antes posible.", uid, meta.LabelEs, roleMention)
				if lang == "en" {
					txt = fmt.Sprintf("Hi <@%s>! I'm **Nori** 💙 I've received your **%s** ticket. I'm pinging %s so someone can assist you shortly.", uid, meta.LabelEn, roleMention)
				}
				_, _ = a.Session.ChannelMessageSendComplex(ch.ID, &discordgo.MessageSend{Content: txt, AllowedMentions: allowed})
			} else {
				btnLbl := "Necesito ayuda del staff"
				intro := fmt.Sprintf("¡Hola <@%s>! Esto podría ayudarte de inmediato:\n\n", uid)
				if lang == "en" {
					btnLbl = "I still need staff help"
					intro = fmt.Sprintf("Hi <@%s>! Here is what I found that may help right away:\n\n", uid)
				}
				triage := core.NewNoriEmbed("Nori • Primera atención automática")
				triage.Description = intro + noriRes.Reply
				_, _ = a.Session.ChannelMessageSendComplex(ch.ID, &discordgo.MessageSend{
					Embeds: []*discordgo.MessageEmbed{triage},
					Components: []discordgo.MessageComponent{
						discordgo.ActionsRow{Components: []discordgo.MessageComponent{
							discordgo.Button{CustomID: "ticket:btn:pingstaff", Label: btnLbl, Emoji: &discordgo.ComponentEmoji{Name: "🔔"}, Style: discordgo.PrimaryButton},
						}},
					},
				})
			}

			logEmb := core.NewNoriEmbed("Tickets Logs • Apertura")
			logEmb.Title = "Ticket #" + padded + " abierto"
			logEmb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Canal", Value: "<#" + ch.ID + ">", Inline: true},
				{Name: "Categoría", Value: meta.LabelEs, Inline: true},
				{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", i.Member.User.String(), uid), Inline: true},
			}
			a.LogTicket(ctx, i.GuildID, logEmb)
			a.EditReply(i, "¡Listo! Tu ticket fue creado en <#"+ch.ID+">.")
			return true
		}

		if cid == "ticket:close:confirm" {
			a.DeferReply(i, false)
			reason := modalValues(i)["reason"]
			row, _ := a.Repo.GetTicketByChannel(ctx, i.ChannelID)
			if row == nil {
				a.EditReply(i, "Este canal no corresponde a un ticket registrado.")
				return true
			}
			settings, _ := a.Repo.GetSettings(ctx, i.GuildID)
			cfg := a.Modules.GetConfig(ctx, i.GuildID, config.ModuleTickets)
			maxMsgs := app.IntConfig(cfg, "maxTranscriptMessages", 500)
			meta := config.GetTicketCategoryMeta(row.Category)
			padded := fmt.Sprintf("%04d", row.TicketNumber)
			closedAt := time.Now().UTC()

			ch, _ := a.Session.Channel(i.ChannelID)
			chName := i.ChannelID
			if ch != nil {
				chName = ch.Name
			}
			gName := "TFLives"
			if g, err := a.Session.State.Guild(i.GuildID); err == nil {
				gName = g.Name
			}
			creatorTag := row.CreatorID
			if u, err := a.Session.User(row.CreatorID); err == nil {
				creatorTag = u.String()
			}
			claimedTag := ""
			if row.ClaimedBy != nil && *row.ClaimedBy != "" {
				claimedTag = *row.ClaimedBy
				if u, err := a.Session.User(*row.ClaimedBy); err == nil {
					claimedTag = u.String()
				}
			}

			msgs := fetchTranscriptMessages(a, i.GuildID, i.ChannelID, settings, maxMsgs)
			htmlDoc := GenerateTicketTranscriptHTML(TranscriptData{
				GuildName: gName, ChannelName: chName, TicketNumber: row.TicketNumber,
				CategoryLabel: meta.LabelEs, CreatorTag: creatorTag, CreatorID: row.CreatorID,
				ClaimedByTag: claimedTag, ClosedByTag: i.Member.User.String(), CloseReason: reason,
				CreatedAt: row.CreatedAt, ClosedAt: closedAt, Messages: msgs,
			})
			fileName := fmt.Sprintf("ticket-%s-transcript.html", padded)
			htmlBytes := []byte(htmlDoc)

			_ = a.Repo.CloseTicket(ctx, row.ID, i.Member.User.ID, reason, closedAt)
			_ = a.Session.ChannelPermissionSet(i.ChannelID, row.CreatorID, discordgo.PermissionOverwriteTypeMember, discordgo.PermissionViewChannel, discordgo.PermissionSendMessages)

			claimedDisp := "Sin reclamar"
			if claimedTag != "" {
				claimedDisp = claimedTag
			}
			summary := core.NewNoriEmbed("Tickets Logs • Cierre y Transcripción")
			summary.Title = "Ticket #" + padded + " cerrado"
			summary.Fields = []*discordgo.MessageEmbedField{
				{Name: "Categoría", Value: meta.LabelEs, Inline: true},
				{Name: "Abierto por", Value: fmt.Sprintf("%s (<@%s>)", creatorTag, row.CreatorID), Inline: true},
				{Name: "Atendido por", Value: claimedDisp, Inline: true},
				{Name: "Cerrado por", Value: fmt.Sprintf("%s (<@%s>)", i.Member.User.String(), i.Member.User.ID), Inline: true},
				{Name: "Fecha", Value: fmt.Sprintf("<t:%d:F>", closedAt.Unix()), Inline: true},
				{Name: "Motivo de cierre", Value: reason},
			}

			// Enviar HTML + resumen EXCLUSIVAMENTE a `tickets logs`
			a.LogTicket(ctx, i.GuildID, summary, &discordgo.File{
				Name: fileName, ContentType: "text/html; charset=utf-8", Reader: bytes.NewReader(htmlBytes),
			})

			// Copia silenciosa por DM al creador (falla silenciosamente si tiene DMs cerrados)
			if dm, err := a.Session.UserChannelCreate(row.CreatorID); err == nil && dm != nil {
				_, _ = a.Session.ChannelMessageSendComplex(dm.ID, &discordgo.MessageSend{
					Content: fmt.Sprintf("Tu ticket **#%s** en **%s** ha sido cerrado. Aquí tienes la transcripción completa:", padded, gName),
					Embeds:  []*discordgo.MessageEmbed{summary},
					Files: []*discordgo.File{
						{Name: fileName, ContentType: "text/html; charset=utf-8", Reader: bytes.NewReader(htmlBytes)},
					},
				})
			}

			content := fmt.Sprintf("🔒 Ticket #%s cerrado. Transcripción HTML enviada a **tickets logs**.", padded)
			embeds := []*discordgo.MessageEmbed{summary}
			comps := BuildClosedTicketButtons()
			_, _ = a.Session.InteractionResponseEdit(i.Interaction, &discordgo.WebhookEdit{
				Content: &content, Embeds: &embeds, Components: &comps,
			})
			return true
		}
	}
	return false
}

func fetchTranscriptMessages(a *app.Context, guildID, channelID string, settings *db.GuildSettings, maxMsgs int) []TranscriptMessage {
	if maxMsgs <= 0 {
		maxMsgs = 500
	}
	var out []TranscriptMessage
	before := ""
	for len(out) < maxMsgs {
		limit := min(100, maxMsgs-len(out))
		batch, err := a.Session.ChannelMessages(channelID, limit, before, "", "")
		if err != nil || len(batch) == 0 {
			break
		}
		for _, m := range batch {
			tm := TranscriptMessage{
				ID:        m.ID,
				AuthorTag: m.Author.String(),
				AuthorID:  m.Author.ID,
				AvatarURL: m.Author.AvatarURL("64"),
				IsBot:     m.Author.Bot,
				Content:   m.Content,
				Timestamp: m.Timestamp,
				Edited:    m.EditedTimestamp != nil,
			}
			if mem, err := a.Session.State.Member(guildID, m.Author.ID); err == nil && mem != nil && settings != nil {
				for _, rid := range mem.Roles {
					if (settings.TicketRoleID != nil && rid == *settings.TicketRoleID) || (settings.AdminRoleID != nil && rid == *settings.AdminRoleID) {
						tm.IsStaff = true
						break
					}
				}
			}
			for _, e := range m.Embeds {
				te := TranscriptEmbed{Title: e.Title, Description: e.Description}
				if e.Color != 0 {
					te.Color = fmt.Sprintf("#%06x", e.Color)
				}
				if e.Footer != nil {
					te.Footer = e.Footer.Text
				}
				for _, f := range e.Fields {
					te.Fields = append(te.Fields, TranscriptEmbedField{Name: f.Name, Value: f.Value, Inline: f.Inline})
				}
				tm.Embeds = append(tm.Embeds, te)
			}
			for _, att := range m.Attachments {
				tm.Attachments = append(tm.Attachments, TranscriptAttachment{
					Name: att.Filename, URL: att.URL, ContentType: att.ContentType, Size: att.Size,
				})
			}
			out = append(out, tm)
		}
		before = batch[len(batch)-1].ID
		if len(batch) < limit {
			break
		}
	}
	// Invertir a orden cronológico
	for i, j := 0, len(out)-1; i < j; i, j = i+1, j-1 {
		out[i], out[j] = out[j], out[i]
	}
	return out
}

func appendUnique(list []string, item string) []string {
	for _, x := range list {
		if x == item {
			return list
		}
	}
	return append(list, item)
}

func removeString(list []string, item string) []string {
	var out []string
	for _, x := range list {
		if x != item {
			out = append(out, x)
		}
	}
	return out
}
