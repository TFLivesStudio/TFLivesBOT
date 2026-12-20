package roles

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/TFLivesStudio/TFLivesBOT/internal/db"
	"github.com/bwmarrin/discordgo"
)

func TempRolesDefinition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleTempRoles,
		Name:           "Roles Temporales",
		Description:    "Asigna roles que expiran automáticamente tras una duración configurable. Desactivado por defecto.",
		DefaultEnabled: false,
	}
}

func TempRoleCommand() *discordgo.ApplicationCommand {
	perm := int64(discordgo.PermissionManageRoles)
	return &discordgo.ApplicationCommand{
		Name:                     "temprole",
		Description:              "Gestiona roles temporales (módulo desactivado por defecto)",
		DefaultMemberPermissions: &perm,
		Options: []*discordgo.ApplicationCommandOption{
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "add",
				Description: "Asigna un rol temporal a un usuario",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario destino", Required: true},
					{Type: discordgo.ApplicationCommandOptionRole, Name: "rol", Description: "Rol a asignar", Required: true},
					{Type: discordgo.ApplicationCommandOptionString, Name: "duracion", Description: "Ej. 30m, 12h, 7d", Required: true},
					{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo", Required: false},
				},
			},
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "remove",
				Description: "Quita un rol temporal antes de tiempo",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario destino", Required: true},
					{Type: discordgo.ApplicationCommandOptionRole, Name: "rol", Description: "Rol a quitar", Required: true},
				},
			},
			{
				Type:        discordgo.ApplicationCommandOptionSubCommand,
				Name:        "list",
				Description: "Lista roles temporales activos",
				Options: []*discordgo.ApplicationCommandOption{
					{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Filtrar por usuario", Required: false},
				},
			},
		},
	}
}

// StartTempRoleSweeper runs a context-cancellable loop checking expired temp roles every 60 seconds.
func StartTempRoleSweeper(ctx context.Context, a *app.Context) {
	go func() {
		ticker := time.NewTicker(60 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				sweepExpiredTempRoles(ctx, a)
			}
		}
	}()
}

func sweepExpiredTempRoles(ctx context.Context, a *app.Context) {
	if !a.IsReady() {
		return
	}
	expired, err := a.Repo.ListExpiredTempRoles(ctx, time.Now().UTC())
	if err != nil {
		core.LogWarn("temproles", "Error consultando roles expirados: %v", err)
		return
	}
	for _, tr := range expired {
		if err := a.Session.GuildMemberRoleRemove(tr.GuildID, tr.UserID, tr.RoleID); err != nil {
			core.LogDebug("temproles", "No se pudo remover rol %s a %s (quizá salió): %v", tr.RoleID, tr.UserID, err)
		} else {
			emb := core.NewNoriEmbed("Nori • Roles Temporales")
			emb.Title = "Rol temporal expirado"
			emb.Fields = []*discordgo.MessageEmbedField{
				{Name: "Usuario", Value: "<@" + tr.UserID + ">", Inline: true},
				{Name: "Rol", Value: "<@&" + tr.RoleID + ">", Inline: true},
				{Name: "Motivo original", Value: tr.Reason, Inline: false},
			}
			a.LogGeneral(ctx, tr.GuildID, emb)
		}
		if err := a.Repo.DeleteTempRoleByID(ctx, tr.ID); err != nil {
			core.LogWarn("temproles", "Error borrando registro temprole #%d: %v", tr.ID, err)
		}
	}
}

func HandleTempRoleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	if i.ApplicationCommandData().Name != "temprole" || i.GuildID == "" {
		return false
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleTempRoles) {
		a.ReplyEphemeral(i, "El módulo `tempRoles` está desactivado por defecto. Actívalo desde el Dashboard.")
		return true
	}
	if !a.IsGuildAdmin(ctx, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "Solo administradores pueden gestionar roles temporales.")
		return true
	}
	_, sub := app.SubcommandPath(i)
	opts := app.OptionMap(i)

	switch sub {
	case "add":
		user := opts["usuario"].UserValue(a.Session)
		role := opts["rol"].RoleValue(a.Session, i.GuildID)
		durStr := opts["duracion"].StringValue()
		reason := "Asignación temporal"
		if rOpt, ok := opts["razon"]; ok && strings.TrimSpace(rOpt.StringValue()) != "" {
			reason = strings.TrimSpace(rOpt.StringValue())
		}
		dur, ok := core.ParseDuration(durStr)
		if !ok || dur <= 0 || dur > 365*24*time.Hour {
			a.ReplyEphemeral(i, "Duración inválida. Usa formatos como `30m`, `12h`, `7d` (máx. 365 días).")
			return true
		}
		if user == nil || role == nil {
			a.ReplyEphemeral(i, "Usuario o rol inválidos.")
			return true
		}
		if err := a.Session.GuildMemberRoleAdd(i.GuildID, user.ID, role.ID); err != nil {
			a.ReplyEphemeral(i, "No pude asignar el rol en Discord: "+err.Error())
			return true
		}
		expiresAt := time.Now().UTC().Add(dur)
		modID := ""
		if i.Member != nil && i.Member.User != nil {
			modID = i.Member.User.ID
		}
		if err := a.Repo.AddTempRole(ctx, db.TempRole{
			GuildID:    i.GuildID,
			UserID:     user.ID,
			RoleID:     role.ID,
			AssignedBy: modID,
			Reason:     reason,
			ExpiresAt:  expiresAt,
		}); err != nil {
			a.ReplyEphemeral(i, "Rol asignado, pero hubo error guardando expiración: "+err.Error())
			return true
		}
		emb := core.NewNoriEmbed("Nori • Roles Temporales")
		emb.Title = "Rol temporal asignado"
		emb.Description = fmt.Sprintf("<@%s> recibió <@&%s> por **%s**.", user.ID, role.ID, core.FormatDuration(dur, "es"))
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Expira", Value: fmt.Sprintf("<t:%d:R>", expiresAt.Unix()), Inline: true},
			{Name: "Motivo", Value: reason, Inline: true},
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, true)
		return true

	case "remove":
		user := opts["usuario"].UserValue(a.Session)
		role := opts["rol"].RoleValue(a.Session, i.GuildID)
		if user == nil || role == nil {
			a.ReplyEphemeral(i, "Usuario o rol inválidos.")
			return true
		}
		_ = a.Session.GuildMemberRoleRemove(i.GuildID, user.ID, role.ID)
		_ = a.Repo.RemoveTempRole(ctx, i.GuildID, user.ID, role.ID)
		a.ReplyEphemeral(i, fmt.Sprintf("Rol temporal <@&%s> removido de <@%s>.", role.ID, user.ID))
		return true

	case "list":
		uid := ""
		if uOpt, ok := opts["usuario"]; ok && uOpt.UserValue(a.Session) != nil {
			uid = uOpt.UserValue(a.Session).ID
		}
		list, err := a.Repo.ListTempRoles(ctx, i.GuildID, uid)
		if err != nil {
			a.ReplyEphemeral(i, "Error consultando roles temporales: "+err.Error())
			return true
		}
		if len(list) == 0 {
			a.ReplyEphemeral(i, "No hay roles temporales activos.")
			return true
		}
		lines := make([]string, 0, len(list))
		for _, tr := range list {
			lines = append(lines, fmt.Sprintf("• <@%s> — <@&%s> (expira <t:%d:R>) — %s", tr.UserID, tr.RoleID, tr.ExpiresAt.Unix(), tr.Reason))
		}
		emb := core.NewNoriEmbed("Nori • Roles Temporales")
		emb.Title = fmt.Sprintf("Roles temporales activos (%d)", len(list))
		emb.Description = strings.Join(lines, "\n")
		a.ReplyEmbed(i, emb, true)
		return true
	}
	return true
}
