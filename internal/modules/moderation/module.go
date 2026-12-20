package moderation

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/TFLivesStudio/TFLivesBOT/internal/app"
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/TFLivesStudio/TFLivesBOT/internal/core"
	"github.com/bwmarrin/discordgo"
)

const maxTimeoutDuration = 28 * 24 * time.Hour

func Definition() core.ModuleDefinition {
	return core.ModuleDefinition{
		Key:            config.ModuleModeration,
		Name:           "Moderación",
		Description:    "Warn, timeout, purge, clearwarns y case con razón obligatoria y escalado automático. Kick/ban/softban restringidos exclusivamente a cuentas comprometidas.",
		DefaultEnabled: true,
		DefaultConfig: map[string]any{
			"warnWindowDays": 7,
		},
	}
}

func Commands() []*discordgo.ApplicationCommand {
	modPerm := int64(discordgo.PermissionModerateMembers)
	msgPerm := int64(discordgo.PermissionManageMessages)
	kickPerm := int64(discordgo.PermissionKickMembers)
	banPerm := int64(discordgo.PermissionBanMembers)
	min1, max100, min0, max168 := 1.0, 100.0, 0.0, 168.0
	return []*discordgo.ApplicationCommand{
		{
			Name: "warn", Description: "Aplica una advertencia a un usuario (razón obligatoria)", DefaultMemberPermissions: &modPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario a advertir", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
			},
		},
		{
			Name: "warnings", Description: "Consulta el historial de advertencias de un usuario", DefaultMemberPermissions: &modPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true},
			},
		},
		{
			Name: "clearwarns", Description: "Desactiva todas las advertencias activas de un usuario", DefaultMemberPermissions: &modPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
			},
		},
		{
			Name: "case", Description: "Consulta los detalles de un caso de moderación", DefaultMemberPermissions: &modPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionInteger, Name: "numero", Description: "Número de caso", MinValue: &min1, Required: true},
			},
		},
		{
			Name: "timeout", Description: "Silencia temporalmente a un usuario (razón obligatoria)", DefaultMemberPermissions: &modPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "duracion", Description: "Ej: 10m, 1h, 1d", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
			},
		},
		{
			Name: "purge", Description: "Elimina entre 1 y 100 mensajes del canal (razón obligatoria)", DefaultMemberPermissions: &msgPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionInteger, Name: "cantidad", Description: "Número (1-100)", MinValue: &min1, MaxValue: max100, Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Filtrar por usuario", Required: false},
			},
		},
		{
			Name: "kick", Description: "Expulsa SOLO a una cuenta comprometida (regla estricta)", DefaultMemberPermissions: &kickPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario comprometido", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
				{Type: discordgo.ApplicationCommandOptionBoolean, Name: "cuenta_comprometida", Description: "Confirma si es una cuenta comprometida/hackeada", Required: true},
			},
		},
		{
			Name: "ban", Description: "Banea SOLO a una cuenta comprometida (regla estricta)", DefaultMemberPermissions: &banPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario comprometido", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
				{Type: discordgo.ApplicationCommandOptionBoolean, Name: "cuenta_comprometida", Description: "Confirma si es una cuenta comprometida/hackeada", Required: true},
				{Type: discordgo.ApplicationCommandOptionInteger, Name: "borrar_horas", Description: "Horas de mensajes a borrar (0-168)", MinValue: &min0, MaxValue: max168},
			},
		},
		{
			Name: "softban", Description: "Softban (ban + unban) SOLO para cuentas comprometidas", DefaultMemberPermissions: &banPerm,
			Options: []*discordgo.ApplicationCommandOption{
				{Type: discordgo.ApplicationCommandOptionUser, Name: "usuario", Description: "Usuario comprometido", Required: true},
				{Type: discordgo.ApplicationCommandOptionString, Name: "razon", Description: "Motivo obligatorio", Required: true},
				{Type: discordgo.ApplicationCommandOptionBoolean, Name: "cuenta_comprometida", Description: "Confirma si es una cuenta comprometida/hackeada", Required: true},
			},
		},
	}
}

func ApplyWarnWithEscalation(ctx context.Context, a *app.Context, guildID, targetID, moderatorID, reason string, action Action) (int, int, *EscalationRule) {
	cfg := a.Modules.GetConfig(ctx, guildID, config.ModuleModeration)
	windowDays := app.IntConfig(cfg, "warnWindowDays", 7)
	caseNum, _ := a.Repo.CreateModerationCase(ctx, guildID, targetID, moderatorID, string(action), reason, false, nil)
	warnCount, _ := a.Repo.CountRecentWarns(ctx, guildID, targetID, windowDays)
	esc := EvaluateWarnEscalation(warnCount, DefaultEscalationRules)
	if esc != nil {
		dur := esc.Timeout
		if dur > maxTimeoutDuration {
			dur = maxTimeoutDuration
		}
		until := time.Now().UTC().Add(dur)
		_ = a.Session.GuildMemberTimeout(guildID, targetID, &until)
		durMs := dur.Milliseconds()
		escMod := "nori"
		if a.Session.State.User != nil {
			escMod = a.Session.State.User.ID
		}
		escCase, _ := a.Repo.CreateModerationCase(ctx, guildID, targetID, escMod, string(ActionTimeout), fmt.Sprintf("Escalado automático (%d warns en %d días)", warnCount, windowDays), false, &durMs)
		emb := core.NewNoriEmbed("Moderación • Escalado automático")
		emb.Title = fmt.Sprintf("Caso #%d — Timeout automático", escCase)
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: "<@" + targetID + ">", Inline: true},
			{Name: "Duración", Value: core.FormatDuration(dur, "es"), Inline: true},
			{Name: "Motivo", Value: fmt.Sprintf("Alcanzó %d advertencias activas.", warnCount)},
		}
		a.LogGeneral(ctx, guildID, emb)
	}
	return caseNum, warnCount, esc
}

func canModerate(ctx context.Context, a *app.Context, guildID string, m *discordgo.Member) bool {
	if a.IsGuildAdmin(ctx, guildID, m) {
		return true
	}
	return m != nil && m.Permissions&discordgo.PermissionModerateMembers != 0
}

func HandleCommand(ctx context.Context, a *app.Context, i *discordgo.InteractionCreate) bool {
	cmd := i.ApplicationCommandData().Name
	switch cmd {
	case "warn", "warnings", "clearwarns", "case", "timeout", "purge", "kick", "ban", "softban":
	default:
		return false
	}
	if i.GuildID == "" {
		return true
	}
	if !a.Modules.IsEnabled(ctx, i.GuildID, config.ModuleModeration) {
		a.ReplyEphemeral(i, "El módulo de moderación está desactivado actualmente.")
		return true
	}
	if !canModerate(ctx, a, i.GuildID, i.Member) {
		a.ReplyEphemeral(i, "No tienes permisos suficientes para usar este comando.")
		return true
	}

	opts := app.OptionMap(i)
	modID := ""
	if i.Member != nil && i.Member.User != nil {
		modID = i.Member.User.ID
	}

	switch cmd {
	case "warnings":
		target := opts["usuario"].UserValue(a.Session)
		rows, _ := a.Repo.ListUserWarnings(ctx, i.GuildID, target.ID, 10)
		desc := "Este usuario no tiene sanciones registradas."
		if len(rows) > 0 {
			var lines []string
			for _, r := range rows {
				lines = append(lines, fmt.Sprintf("**#%d** `%s` — %s (<t:%d:R>)", r.CaseNumber, r.Action, r.Reason, r.CreatedAt.Unix()))
			}
			desc = strings.Join(lines, "\n")
		}
		emb := core.NewNoriEmbed("Moderación • Historial")
		emb.Title = "Historial de " + target.String()
		emb.Description = desc
		a.ReplyEmbed(i, emb, true)
		return true

	case "clearwarns":
		target := opts["usuario"].UserValue(a.Session)
		reason := strings.TrimSpace(opts["razon"].StringValue())
		count, _ := a.Repo.ClearUserWarnings(ctx, i.GuildID, target.ID)
		emb := core.NewNoriEmbed("Moderación • Clearwarns")
		emb.Title = "Advertencias limpiadas"
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", target.String(), target.ID), Inline: true},
			{Name: "Moderador", Value: "<@" + modID + ">", Inline: true},
			{Name: "Warns desactivados", Value: fmt.Sprintf("%d", count), Inline: true},
			{Name: "Motivo", Value: reason},
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, true)
		return true

	case "case":
		num := int(opts["numero"].IntValue())
		c, _ := a.Repo.GetModerationCase(ctx, i.GuildID, num)
		if c == nil {
			a.ReplyEphemeral(i, fmt.Sprintf("No existe ningún caso con el número **#%d**.", num))
			return true
		}
		status, comp := "Inactivo / limpiado", "No"
		if c.Active {
			status = "Activo"
		}
		if c.CompromisedAccount {
			comp = "Sí"
		}
		emb := core.NewNoriEmbed(fmt.Sprintf("Moderación • Caso #%d", c.CaseNumber))
		emb.Title = fmt.Sprintf("Caso #%d — %s", c.CaseNumber, strings.ToUpper(c.Action))
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario objetivo", Value: fmt.Sprintf("<@%s> (`%s`)", c.TargetUserID, c.TargetUserID), Inline: true},
			{Name: "Moderador", Value: "<@" + c.ModeratorID + ">", Inline: true},
			{Name: "Estado", Value: status, Inline: true},
			{Name: "Cuenta comprometida", Value: comp, Inline: true},
			{Name: "Fecha", Value: fmt.Sprintf("<t:%d:F>", c.CreatedAt.Unix()), Inline: true},
			{Name: "Motivo", Value: c.Reason},
		}
		a.ReplyEmbed(i, emb, true)
		return true

	case "warn":
		target := opts["usuario"].UserValue(a.Session)
		reason := strings.TrimSpace(opts["razon"].StringValue())
		caseNum, warnCount, esc := ApplyWarnWithEscalation(ctx, a, i.GuildID, target.ID, modID, reason, ActionWarn)
		emb := core.NewNoriEmbed("Moderación • Warn")
		emb.Title = fmt.Sprintf("Caso #%d — Advertencia aplicada", caseNum)
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", target.String(), target.ID), Inline: true},
			{Name: "Moderador", Value: "<@" + modID + ">", Inline: true},
			{Name: "Warns activos", Value: fmt.Sprintf("%d", warnCount), Inline: true},
			{Name: "Motivo", Value: reason},
		}
		if esc != nil {
			emb.Fields = append(emb.Fields, &discordgo.MessageEmbedField{
				Name:  "Escalado automático",
				Value: "Se aplicó un timeout de **" + core.FormatDuration(esc.Timeout, "es") + "**.",
			})
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, false)
		return true

	case "timeout":
		target := opts["usuario"].UserValue(a.Session)
		durRaw := opts["duracion"].StringValue()
		reason := strings.TrimSpace(opts["razon"].StringValue())
		dur, ok := core.ParseDuration(durRaw)
		if !ok || dur > maxTimeoutDuration {
			a.ReplyEphemeral(i, "Duración inválida. Usa formatos como `10m`, `1h`, `1d` (máximo 28 días).")
			return true
		}
		until := time.Now().UTC().Add(dur)
		if err := a.Session.GuildMemberTimeout(i.GuildID, target.ID, &until); err != nil {
			a.ReplyEphemeral(i, "No puedo aplicar timeout a ese usuario (verifica jerarquía de roles).")
			return true
		}
		durMs := dur.Milliseconds()
		caseNum, _ := a.Repo.CreateModerationCase(ctx, i.GuildID, target.ID, modID, string(ActionTimeout), reason, false, &durMs)
		emb := core.NewNoriEmbed("Moderación • Timeout")
		emb.Title = fmt.Sprintf("Caso #%d — Timeout aplicado", caseNum)
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", target.String(), target.ID), Inline: true},
			{Name: "Moderador", Value: "<@" + modID + ">", Inline: true},
			{Name: "Duración", Value: core.FormatDuration(dur, "es"), Inline: true},
			{Name: "Motivo", Value: reason},
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, false)
		return true

	case "purge":
		amount := int(opts["cantidad"].IntValue())
		reason := strings.TrimSpace(opts["razon"].StringValue())
		var filterUser *discordgo.User
		if u, ok := opts["usuario"]; ok {
			filterUser = u.UserValue(a.Session)
		}
		fetchLimit := amount
		if filterUser != nil {
			fetchLimit = 100
		}
		msgs, err := a.Session.ChannelMessages(i.ChannelID, fetchLimit, "", "", "")
		if err != nil {
			a.ReplyEphemeral(i, "No pude obtener los mensajes de este canal.")
			return true
		}
		var ids []string
		for _, m := range msgs {
			if filterUser != nil && (m.Author == nil || m.Author.ID != filterUser.ID) {
				continue
			}
			ids = append(ids, m.ID)
			if len(ids) >= amount {
				break
			}
		}
		if len(ids) > 0 {
			_ = a.Session.ChannelMessagesBulkDelete(i.ChannelID, ids)
		}
		targetRef := "channel:" + i.ChannelID
		if filterUser != nil {
			targetRef = filterUser.ID
		}
		caseNum, _ := a.Repo.CreateModerationCase(ctx, i.GuildID, targetRef, modID, string(ActionPurge), reason, false, nil)
		emb := core.NewNoriEmbed("Moderación • Purge")
		emb.Title = fmt.Sprintf("Caso #%d — Mensajes eliminados", caseNum)
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Canal", Value: "<#" + i.ChannelID + ">", Inline: true},
			{Name: "Cantidad", Value: fmt.Sprintf("%d", len(ids)), Inline: true},
			{Name: "Moderador", Value: "<@" + modID + ">", Inline: true},
			{Name: "Motivo", Value: reason},
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, true)
		return true

	default: // kick, ban, softban (SOLO cuenta comprometida)
		action := Action(cmd)
		target := opts["usuario"].UserValue(a.Session)
		reason := strings.TrimSpace(opts["razon"].StringValue())
		comp := opts["cuenta_comprometida"].BoolValue()
		lang := core.DetectLanguage(reason, a.Env.DefaultLanguage)
		val := ValidateSevereSanction(action, comp, reason)
		if !val.Allowed {
			msg := val.ErrorES
			if lang == "en" {
				msg = val.ErrorEN
			}
			a.ReplyEphemeral(i, msg)
			return true
		}

		var err error
		switch action {
		case ActionKick:
			err = a.Session.GuildMemberDeleteWithReason(i.GuildID, target.ID, "[Cuenta comprometida] "+reason)
		case ActionBan:
			days := 1
			if hOpt, ok := opts["borrar_horas"]; ok {
				days = int(hOpt.IntValue()) / 24
			}
			err = a.Session.GuildBanCreateWithReason(i.GuildID, target.ID, "[Cuenta comprometida] "+reason, days)
		case ActionSoftban:
			err = a.Session.GuildBanCreateWithReason(i.GuildID, target.ID, "[Softban - Cuenta comprometida] "+reason, 1)
			if err == nil {
				_ = a.Session.GuildBanDelete(i.GuildID, target.ID)
			}
		}
		if err != nil {
			a.ReplyEphemeral(i, fmt.Sprintf("No pude ejecutar `%s` (verifica jerarquía de roles): %v", action, err))
			return true
		}
		caseNum, _ := a.Repo.CreateModerationCase(ctx, i.GuildID, target.ID, modID, string(action), reason, true, nil)
		emb := core.NewNoriEmbed("Moderación • " + strings.ToUpper(string(action)))
		emb.Title = fmt.Sprintf("Caso #%d — %s (Cuenta comprometida)", caseNum, strings.ToUpper(string(action)))
		emb.Fields = []*discordgo.MessageEmbedField{
			{Name: "Usuario", Value: fmt.Sprintf("%s (<@%s>)", target.String(), target.ID), Inline: true},
			{Name: "Moderador", Value: "<@" + modID + ">", Inline: true},
			{Name: "Cuenta comprometida", Value: "Sí (confirmado)", Inline: true},
			{Name: "Motivo", Value: reason},
		}
		a.LogGeneral(ctx, i.GuildID, emb)
		a.ReplyEmbed(i, emb, false)
		return true
	}
}
