package voice

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/bwmarrin/discordgo"
)

func setVoiceUserLimit(s *discordgo.Session, channelID string, limit int) (*discordgo.Channel, error) {
	if limit > 0 {
		return s.ChannelEditComplex(channelID, &discordgo.ChannelEdit{UserLimit: limit})
	}
	body, err := s.RequestWithBucketID("PATCH", discordgo.EndpointChannel(channelID), map[string]any{"user_limit": 0}, discordgo.EndpointChannel(channelID))
	if err != nil {
		return nil, err
	}
	var ch discordgo.Channel
	if err := json.Unmarshal(body, &ch); err != nil {
		return nil, err
	}
	return &ch, nil
}

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleJoinToCreate,
		Name:           "Join-to-Create (Voz Temporal)",
		Description:    "Crea salas de voz temporales (máx. 5 por defecto) con dashboard interactivo de botones y formularios dentro del chat del canal de voz.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"defaultUserLimit":    config.DefaultJTCUserLimit,
			"channelNameTemplate": "Sala de {user}",
		},
	}
}

func Command() *discordgo.ApplicationCommand {
	min0, max99 := 0.0, 99.0
	return &discordgo.ApplicationCommand{
		Name:        "voice",
		Description: "Controla tu sala de voz temporal (Join-to-Create)",
		Options: []*discordgo.ApplicationCommandOption{
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "lock", Description: "Bloquea tu sala para que nadie más entre"},
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "unlock", Description: "Abre tu sala de voz temporal"},
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "limit", Description: "Cambia el límite de usuarios (0 = sin límite)", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionInteger, Name: "cantidad", Description: "0-99", MinValue: &min0, MaxValue: max99, Required: true}}},
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "rename", Description: "Cambia el nombre de tu sala", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionString, Name: "nombre", Description: "Nuevo nombre", Required: true}}},
			{Type: discordgo.ApplicationCommandOptionSubCommand, Name: "kick", Description: "Desconecta a un usuario", Options: []*discordgo.ApplicationCommandOption{{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true}}},
		},
	}
}

func BuildVoiceControlComponents(locked, hidden bool) []discordgo.MessageComponent {
	lockLabel, lockEmoji, lockStyle := "Bloquear", "🔒", discordgo.SecondaryButton
	if locked {
		lockLabel, lockEmoji, lockStyle = "Desbloquear", "🔓", discordgo.SuccessButton
	}
	hideLabel, hideEmoji := "Ocultar", "🙈"
	if hidden {
		hideLabel, hideEmoji = "Mostrar", "👁️"
	}
	return []discordgo.MessageComponent{
		discordgo.ActionsRow{Components: []discordgo.MessageComponent{
			discordgo.Button{CustomID: "voice:btn:limit", Label: "Límite", Emoji: &discordgo.ComponentEmoji{Name: "👥"}, Style: discordgo.PrimaryButton},
			discordgo.Button{CustomID: "voice:btn:rename", Label: "Renombrar", Emoji: &discordgo.ComponentEmoji{Name: "✏️"}, Style: discordgo.SecondaryButton},
			discordgo.Button{CustomID: "voice:btn:togglelock", Label: lockLabel, Emoji: &discordgo.ComponentEmoji{Name: lockEmoji}, Style: lockStyle},
			discordgo.Button{CustomID: "voice:btn:togglehide", Label: hideLabel, Emoji: &discordgo.ComponentEmoji{Name: hideEmoji}, Style: discordgo.SecondaryButton},
		}},
		discordgo.ActionsRow{Components: []discordgo.MessageComponent{
			discordgo.Button{CustomID: "voice:btn:permit", Label: "Permitir", Emoji: &discordgo.ComponentEmoji{Name: "✅"}, Style: discordgo.SuccessButton},
			discordgo.Button{CustomID: "voice:btn:kick", Label: "Expulsar", Emoji: &discordgo.ComponentEmoji{Name: "👢"}, Style: discordgo.DangerButton},
			discordgo.Button{CustomID: "voice:btn:transfer", Label: "Transferir dueño", Emoji: &discordgo.ComponentEmoji{Name: "👑"}, Style: discordgo.SecondaryButton},
		}},
	}
}

func BuildVoiceControlEmbed(ownerID string, userLimit int, locked, hidden bool) *discordgo.MessageEmbed {
	limTxt := fmt.Sprintf("%d personas", userLimit)
	if userLimit == 0 {
		limTxt = "Sin límite"
	}
	lockTxt, hideTxt := "🔓 Abierta", "👁️ Visible"
	if locked {
		lockTxt = "🔒 Bloqueada"
	}
	if hidden {
		hideTxt = "🙈 Oculta"
	}
	emb := core.NewNoriEmbed("Nori • Control de Sala Temporal")
	emb.Title = "Panel de tu sala de voz temporal 🎙️"
	emb.Description = strings.Join([]string{
		fmt.Sprintf("¡Hola <@%s>! Soy **Nori** 💙 Aquí tienes tu mini **dashboard** para controlar tu sala de voz sin complicaciones:", ownerID),
		"",
		"• **👥 Límite** — Cambia cuántas personas pueden entrar (`0` = sin límite).",
		"• **✏️ Renombrar** — Dale un nombre único a tu sala.",
		"• **🔒 Bloquear / Desbloquear** — Cierra o abre el acceso para todos.",
		"• **🙈 Ocultar / Mostrar** — Oculta o muestra tu canal en la lista.",
		"• **✅ Permitir** — Autoriza a un amigo aunque la sala esté bloqueada/oculta.",
		"• **👢 Expulsar** — Desconecta a alguien de tu sala.",
		"• **👑 Transferir dueño** — Pásale el control a otro miembro.",
		"",
		"*Cuando todos salgan, la sala se eliminará automáticamente.*",
	}, "\n")
	emb.Fields = []*discordgo.MessageEmbedField{
		{Name: "Dueño", Value: "<@" + ownerID + ">", Inline: true},
		{Name: "Límite actual", Value: limTxt, Inline: true},
		{Name: "Estado", Value: lockTxt + " • " + hideTxt, Inline: true},
	}
	return emb
}

func getPrivacyState(ch *discordgo.Channel) (locked, hidden bool) {
	if ch == nil {
		return false, false
	}
	for _, ow := range ch.PermissionOverwrites {
		if ow.ID == ch.GuildID {
			locked = ow.Deny&discordgo.PermissionVoiceConnect != 0
			hidden = ow.Deny&discordgo.PermissionViewChannel != 0
			break
		}
	}
	return locked, hidden
}

func refreshControlPanel(a *app.Context, ch *discordgo.Channel, ownerID string, msgID *string) {
	if msgID == nil || *msgID == "" || ch == nil {
		return
	}
	locked, hidden := getPrivacyState(ch)
	emb := BuildVoiceControlEmbed(ownerID, ch.UserLimit, locked, hidden)
	comps := BuildVoiceControlComponents(locked, hidden)
	_, _ = a.Session.ChannelMessageEditComplex(&discordgo.MessageEdit{
		ID:         *msgID,
		Channel:    ch.ID,
		Embeds:     &[]*discordgo.MessageEmbed{emb},
		Components: &comps,
	})
}

func Register(a *app.Context) {
	a.Session.AddHandler(func(s *discordgo.Session, vs *discordgo.VoiceStateUpdate) {
		if vs.GuildID == "" {
			return
		}
		ctx := context.Background()
		if !a.Modules.IsEnabled(ctx, vs.GuildID, config.ModuleJoinToCreate) {
			return
		}
		settings, err := a.Repo.GetSettings(ctx, vs.GuildID)
		if err != nil || settings == nil {
			return
		}
		cfg := a.Modules.GetConfig(ctx, vs.GuildID, config.ModuleJoinToCreate)

		// Crear sala cuando entra al canal generador
		if settings.JTCChannelID != nil && vs.ChannelID == *settings.JTCChannelID {
			display := vs.UserID
			if m := vs.Member; m != nil {
				if m.Nick != "" {
					display = m.Nick
				} else if m.User != nil {
					display = m.User.Username
				}
			}
			tpl := app.StringConfig(cfg, "channelNameTemplate", "Sala de {user}")
			name := strings.ReplaceAll(tpl, "{user}", display)
			if len(name) > 90 {
				name = name[:90]
			}
			limit := app.IntConfig(cfg, "defaultUserLimit", config.DefaultJTCUserLimit)
			if limit < 0 {
				limit = config.DefaultJTCUserLimit
			}
			parentID := ""
			if settings.JTCCategoryID != nil && *settings.JTCCategoryID != "" {
				parentID = *settings.JTCCategoryID
			} else if genCh, err := s.State.Channel(vs.ChannelID); err == nil {
				parentID = genCh.ParentID
			}

			ownerAllow := int64(discordgo.PermissionVoiceConnect | discordgo.PermissionVoiceSpeak | discordgo.PermissionVoiceMoveMembers | discordgo.PermissionManageChannels | discordgo.PermissionViewChannel | discordgo.PermissionSendMessages)
			ows := []*discordgo.PermissionOverwrite{
				{ID: vs.UserID, Type: discordgo.PermissionOverwriteTypeMember, Allow: ownerAllow},
			}
			if s.State.User != nil {
				ows = append(ows, &discordgo.PermissionOverwrite{
					ID:    s.State.User.ID,
					Type:  discordgo.PermissionOverwriteTypeMember,
					Allow: ownerAllow | discordgo.PermissionEmbedLinks,
				})
			}

			created, err := s.GuildChannelCreateComplex(vs.GuildID, discordgo.GuildChannelCreateData{
				Name:                 name,
				Type:                 discordgo.ChannelTypeGuildVoice,
				ParentID:             parentID,
				UserLimit:            limit,
				PermissionOverwrites: ows,
			})
			if err == nil && created != nil {
				_ = s.GuildMemberMove(vs.GuildID, vs.UserID, &created.ID)
				var ctrlID *string
				if sent, err := s.ChannelMessageSendComplex(created.ID, &discordgo.MessageSend{
					Content:    "<@" + vs.UserID + ">",
					Embeds:     []*discordgo.MessageEmbed{BuildVoiceControlEmbed(vs.UserID, limit, false, false)},
					Components: BuildVoiceControlComponents(false, false),
				}); err == nil && sent != nil {
					ctrlID = &sent.ID
				}
				_ = a.Repo.InsertTempVoice(ctx, db.TempVoiceChannel{
					ChannelID:        created.ID,
					GuildID:          vs.GuildID,
					OwnerID:          vs.UserID,
					ControlMessageID: ctrlID,
				})
			}
		}

		// Borrar sala vacía
		oldCh := ""
		if vs.BeforeUpdate != nil {
			oldCh = vs.BeforeUpdate.ChannelID
		}
		if oldCh != "" && oldCh != vs.ChannelID {
			if tracked, _ := a.Repo.GetTempVoice(ctx, oldCh); tracked != nil {
				occupied := false
				if g, err := s.State.Guild(vs.GuildID); err == nil {
					for _, state := range g.VoiceStates {
						if state.ChannelID == oldCh {
							occupied = true
							break
						}
					}
				}
				if !occupied {
					_ = a.Repo.DeleteTempVoice(ctx, oldCh)
					_, _ = s.ChannelDelete(oldCh)
				}
			}
		}
	})
}

func currentVoiceChannelID(a *app.Context, guildID, userID string) string {
	if vs, err := a.Session.State.VoiceState(guildID, userID); err == nil && vs != nil {
		return vs.ChannelID
	}
	return ""
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "voice" || i.GuildID == "" {
		return false
	}
	vcID := currentVoiceChannelID(a, i.GuildID, i.Member.User.ID)
	if vcID == "" {
		a.ReplyEphemeral(i, "Debes estar dentro de tu sala de voz temporal.")
		return true
	}
	tracked, _ := a.Repo.GetTempVoice(ctx, vcID)
	if tracked == nil || (tracked.OwnerID != i.Member.User.ID && !a.IsGuildAdmin(ctx, i.GuildID, i.Member)) {
		a.ReplyEphemeral(i, "Solo el dueño de esta sala temporal puede configurarla 💙")
		return true
	}
	_, sub := app.SubcommandPath(i)
	opts := app.OptionMap(i)
	switch sub {
	case "lock":
		_ = a.Session.ChannelPermissionSet(vcID, i.GuildID, discordgo.PermissionOverwriteTypeRole, 0, discordgo.PermissionVoiceConnect)
		a.ReplyEphemeral(i, "🔒 Tu sala ahora está bloqueada para todos.")
	case "unlock":
		_ = a.Session.ChannelPermissionSet(vcID, i.GuildID, discordgo.PermissionOverwriteTypeRole, 0, 0)
		a.ReplyEphemeral(i, "🔓 Tu sala ahora está abierta.")
	case "limit":
		lim := int(opts["cantidad"].IntValue())
		_, _ = setVoiceUserLimit(a.Session, vcID, lim)
		if lim == 0 {
			a.ReplyEphemeral(i, "👥 Límite eliminado.")
		} else {
			a.ReplyEphemeral(i, fmt.Sprintf("👥 Límite actualizado a **%d** personas.", lim))
		}
	case "rename":
		name := strings.TrimSpace(opts["nombre"].StringValue())
		if len(name) > 80 {
			name = name[:80]
		}
		_, _ = a.Session.ChannelEditComplex(vcID, &discordgo.ChannelEdit{Name: name})
		a.ReplyEphemeral(i, "✏️ Sala renombrada a **"+name+"**.")
	case "kick":
		target := opts["usuario"].UserValue(a.Session)
		_ = a.Session.GuildMemberMove(i.GuildID, target.ID, nil)
		a.ReplyEphemeral(i, "👢 <@"+target.ID+"> fue desconectado de tu sala.")
	}
	if ch, err := a.Session.Channel(vcID); err == nil {
		refreshControlPanel(a, ch, tracked.OwnerID, tracked.ControlMessageID)
	}
	return true
}

func HandleComponent(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.GuildID == "" {
		return false
	}
	var cid string
	switch i.Type {
	case discordgo.InteractionMessageComponent:
		cid = i.MessageComponentData().CustomID
	case discordgo.InteractionModalSubmit:
		cid = i.ModalSubmitData().CustomID
	default:
		return false
	}
	if !strings.HasPrefix(cid, "voice:") {
		return false
	}
	tracked, _ := a.Repo.GetTempVoice(ctx, i.ChannelID)
	if tracked == nil {
		a.ReplyEphemeral(i, "Esta sala temporal ya no está activa.")
		return true
	}
	if tracked.OwnerID != i.Member.User.ID && !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, fmt.Sprintf("Solo <@%s> (el dueño de esta sala) puede usar estos controles. 💙", tracked.OwnerID))
		return true
	}
	ch, err := a.Session.Channel(tracked.ChannelID)
	if err != nil || ch == nil {
		a.ReplyEphemeral(i, "No pude encontrar este canal de voz.")
		return true
	}

	if i.Type == discordgo.InteractionMessageComponent {
		data := i.MessageComponentData()
		if strings.HasPrefix(cid, "voice:btn:") {
			action := strings.TrimPrefix(cid, "voice:btn:")
			switch action {
			case "limit":
				cur := ch.UserLimit
				if cur == 0 {
					cur = config.DefaultJTCUserLimit
				}
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseModal,
					Data: &discordgo.InteractionResponseData{
						CustomID: "voice:modal:limit", Title: "Cambiar límite de usuarios",
						Components: []discordgo.MessageComponent{discordgo.ActionsRow{Components: []discordgo.MessageComponent{
							discordgo.TextInput{CustomID: "limit", Label: "Máximo de personas (0 = sin límite)", Value: strconv.Itoa(cur), Style: discordgo.TextInputShort, Required: true, MaxLength: 2},
						}}},
					},
				})
			case "rename":
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseModal,
					Data: &discordgo.InteractionResponseData{
						CustomID: "voice:modal:rename", Title: "Renombrar tu sala de voz",
						Components: []discordgo.MessageComponent{discordgo.ActionsRow{Components: []discordgo.MessageComponent{
							discordgo.TextInput{CustomID: "name", Label: "Nuevo nombre del canal", Value: ch.Name, Style: discordgo.TextInputShort, Required: true, MaxLength: 80},
						}}},
					},
				})
			case "togglelock":
				locked, hidden := getPrivacyState(ch)
				nextLocked := !locked
				var deny int64
				if hidden {
					deny |= discordgo.PermissionViewChannel
				}
				if nextLocked {
					deny |= discordgo.PermissionVoiceConnect
				}
				_ = a.Session.ChannelPermissionSet(ch.ID, i.GuildID, discordgo.PermissionOverwriteTypeRole, 0, deny)
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseUpdateMessage,
					Data: &discordgo.InteractionResponseData{
						Embeds:     []*discordgo.MessageEmbed{BuildVoiceControlEmbed(tracked.OwnerID, ch.UserLimit, nextLocked, hidden)},
						Components: BuildVoiceControlComponents(nextLocked, hidden),
					},
				})
			case "togglehide":
				locked, hidden := getPrivacyState(ch)
				nextHidden := !hidden
				var deny int64
				if nextHidden {
					deny |= discordgo.PermissionViewChannel
				}
				if locked {
					deny |= discordgo.PermissionVoiceConnect
				}
				_ = a.Session.ChannelPermissionSet(ch.ID, i.GuildID, discordgo.PermissionOverwriteTypeRole, 0, deny)
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseUpdateMessage,
					Data: &discordgo.InteractionResponseData{
						Embeds:     []*discordgo.MessageEmbed{BuildVoiceControlEmbed(tracked.OwnerID, ch.UserLimit, locked, nextHidden)},
						Components: BuildVoiceControlComponents(locked, nextHidden),
					},
				})
			case "permit", "kick", "transfer":
				minV := 1
				ph, msg := "Elige usuario...", "Selecciona un usuario:"
				if action == "permit" {
					ph, msg = "Elige a quién permitir entrar", "Selecciona al amigo que podrá ver y entrar en esta sala:"
				} else if action == "kick" {
					ph, msg = "Elige a quién desconectar", "Selecciona al usuario a expulsar de tu sala:"
				} else {
					ph, msg = "Elige al nuevo dueño", "Selecciona a quién le pasarás el control de esta sala:"
				}
				_ = a.Session.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
					Type: discordgo.InteractionResponseChannelMessageWithSource,
					Data: &discordgo.InteractionResponseData{
						Content: msg, Flags: discordgo.MessageFlagsEphemeral,
						Components: []discordgo.MessageComponent{discordgo.ActionsRow{Components: []discordgo.MessageComponent{
							discordgo.SelectMenu{MenuType: discordgo.UserSelectMenu, CustomID: "voice:user:" + action, Placeholder: ph, MinValues: &minV, MaxValues: 1},
						}}},
					},
				})
			}
			return true
		}

		if strings.HasPrefix(cid, "voice:user:") {
			targetID := data.Values[0]
			action := strings.TrimPrefix(cid, "voice:user:")
			switch action {
			case "permit":
				allow := int64(discordgo.PermissionViewChannel | discordgo.PermissionVoiceConnect | discordgo.PermissionVoiceSpeak | discordgo.PermissionSendMessages)
				_ = a.Session.ChannelPermissionSet(ch.ID, targetID, discordgo.PermissionOverwriteTypeMember, allow, 0)
				a.ReplyEphemeral(i, "✅ <@"+targetID+"> ahora tiene permiso para entrar y hablar en tu sala.")
			case "kick":
				if targetID == tracked.OwnerID {
					a.ReplyEphemeral(i, "No puedes expulsarte a ti mismo 😅")
					return true
				}
				_ = a.Session.GuildMemberMove(i.GuildID, targetID, nil)
				a.ReplyEphemeral(i, "👢 <@"+targetID+"> fue desconectado de tu sala.")
			case "transfer":
				_ = a.Repo.UpdateTempVoiceOwner(ctx, ch.ID, targetID)
				allow := int64(discordgo.PermissionVoiceConnect | discordgo.PermissionVoiceSpeak | discordgo.PermissionVoiceMoveMembers | discordgo.PermissionManageChannels | discordgo.PermissionViewChannel | discordgo.PermissionSendMessages)
				_ = a.Session.ChannelPermissionSet(ch.ID, targetID, discordgo.PermissionOverwriteTypeMember, allow, 0)
				if updated, err := a.Session.Channel(ch.ID); err == nil {
					refreshControlPanel(a, updated, targetID, tracked.ControlMessageID)
				}
				a.ReplyEphemeral(i, "👑 Ahora <@"+targetID+"> es el nuevo dueño de esta sala temporal.")
			}
			return true
		}
	}

	if i.Type == discordgo.InteractionModalSubmit {
		vals := make(map[string]string)
		for _, row := range i.ModalSubmitData().Components {
			if ar, ok := row.(*discordgo.ActionsRow); ok {
				for _, c := range ar.Components {
					if ti, ok := c.(*discordgo.TextInput); ok {
						vals[ti.CustomID] = strings.TrimSpace(ti.Value)
					}
				}
			}
		}
		if cid == "voice:modal:limit" {
			lim, err := strconv.Atoi(vals["limit"])
			if err != nil || lim < 0 || lim > 99 {
				a.ReplyEphemeral(i, "Introduce un número válido entre `0` y `99`.")
				return true
			}
			if updated, err := setVoiceUserLimit(a.Session, ch.ID, lim); err == nil {
				refreshControlPanel(a, updated, tracked.OwnerID, tracked.ControlMessageID)
			}
			if lim == 0 {
				a.ReplyEphemeral(i, "👥 Límite quitado (sin límite).")
			} else {
				a.ReplyEphemeral(i, fmt.Sprintf("👥 Límite actualizado a **%d** personas.", lim))
			}
		} else if cid == "voice:modal:rename" {
			name := vals["name"]
			if name == "" {
				a.ReplyEphemeral(i, "El nombre no puede estar vacío.")
				return true
			}
			if len(name) > 80 {
				name = name[:80]
			}
			if updated, err := a.Session.ChannelEditComplex(ch.ID, &discordgo.ChannelEdit{Name: name}); err == nil {
				refreshControlPanel(a, updated, tracked.OwnerID, tracked.ControlMessageID)
			}
			a.ReplyEphemeral(i, "✏️ ¡Listo! Sala renombrada a **"+name+"**.")
		}
		return true
	}
	return false
}
