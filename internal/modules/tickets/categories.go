package tickets

import (
	"github.com/TFLivesStudio/TFLivesBOT/internal/config"
	"github.com/bwmarrin/discordgo"
)

type ModalField struct {
	ID          string
	Label       string
	Placeholder string
	Style       discordgo.TextInputStyle
	Required    bool
	MaxLength   int
}

var ModalFieldsByCategory = map[config.TicketCategoryKey][]ModalField{
	config.TicketGeneral: {
		{ID: "subject", Label: "Asunto breve", Placeholder: "Resume tu duda en una línea", Style: discordgo.TextInputShort, Required: true, MaxLength: 100},
		{ID: "details", Label: "¿En qué te podemos ayudar?", Placeholder: "Describe tu consulta con claridad...", Style: discordgo.TextInputParagraph, Required: true, MaxLength: 800},
	},
	config.TicketReports: {
		{ID: "target", Label: "Usuario reportado o apelación", Placeholder: "Ej: @usuario o Apelación de warn", Style: discordgo.TextInputShort, Required: true, MaxLength: 120},
		{ID: "details", Label: "¿Qué ocurrió?", Placeholder: "Explica los hechos brevemente...", Style: discordgo.TextInputParagraph, Required: true, MaxLength: 800},
		{ID: "evidence", Label: "Pruebas o enlaces (opcional)", Placeholder: "Capturas, clips o IDs", Style: discordgo.TextInputShort, Required: false, MaxLength: 300},
	},
	config.TicketBugs: {
		{ID: "location", Label: "¿Dónde ocurrió el error?", Placeholder: "Ej: Servidor, mod, Discord...", Style: discordgo.TextInputShort, Required: true, MaxLength: 120},
		{ID: "details", Label: "¿Cómo reproducir el bug?", Placeholder: "Pasos y mensaje de error...", Style: discordgo.TextInputParagraph, Required: true, MaxLength: 800},
	},
	config.TicketPayments: {
		{ID: "order", Label: "ID de pedido o producto", Placeholder: "Ej: #ORD-1234", Style: discordgo.TextInputShort, Required: true, MaxLength: 120},
		{ID: "details", Label: "Describe el problema", Placeholder: "Ej: no recibí mi compra...", Style: discordgo.TextInputParagraph, Required: true, MaxLength: 800},
	},
	config.TicketPartnerships: {
		{ID: "project", Label: "Nombre del proyecto / canal", Placeholder: "Nombre y enlace principal", Style: discordgo.TextInputShort, Required: true, MaxLength: 150},
		{ID: "details", Label: "Propuesta o postulación", Placeholder: "Cuéntanos brevemente...", Style: discordgo.TextInputParagraph, Required: true, MaxLength: 800},
	},
}

func BuildCategoryModal(key config.TicketCategoryKey) *discordgo.InteractionResponseData {
	meta := config.GetTicketCategoryMeta(string(key))
	title := meta.LabelEs
	if len(title) > 45 {
		title = title[:45]
	}
	fields := ModalFieldsByCategory[key]
	if len(fields) == 0 {
		fields = ModalFieldsByCategory[config.TicketGeneral]
	}
	comps := make([]discordgo.MessageComponent, 0, len(fields))
	for _, f := range fields {
		comps = append(comps, discordgo.ActionsRow{
			Components: []discordgo.MessageComponent{
				discordgo.TextInput{
					CustomID:    f.ID,
					Label:       f.Label,
					Placeholder: f.Placeholder,
					Style:       f.Style,
					Required:    f.Required,
					MaxLength:   f.MaxLength,
				},
			},
		})
	}
	return &discordgo.InteractionResponseData{
		CustomID:   "ticket:modal:" + string(key),
		Title:      title,
		Components: comps,
	}
}
