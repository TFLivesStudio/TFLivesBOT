package config

const (
	BotName             = "Nori"
	BotVersion          = "3.0.0-go"
	NoriColor           = 0x509efc
	NoriColorHex        = "#509efc"
	MaxOpenTicketsUser  = 3
	DefaultJTCUserLimit = 5
)

type ModuleKey string

const (
	ModuleModeration       ModuleKey = "moderation"
	ModuleAutomod          ModuleKey = "automod"
	ModuleTickets          ModuleKey = "tickets"
	ModuleLogs             ModuleKey = "logs"
	ModuleLevels           ModuleKey = "levels"
	ModuleRules            ModuleKey = "rules"
	ModuleWelcome          ModuleKey = "welcome"
	ModuleBoost            ModuleKey = "boost"
	ModuleJoinToCreate     ModuleKey = "joinToCreate"
	ModuleAssistant        ModuleKey = "assistant"
	ModuleAutoroles        ModuleKey = "autoroles"
	ModuleTempRoles        ModuleKey = "tempRoles"
	ModuleMusic            ModuleKey = "music"
	ModuleStreamAlerts     ModuleKey = "streamAlerts"
	ModuleGameServerStatus ModuleKey = "gameServerStatus"
	ModuleMinigames        ModuleKey = "minigames"
)

var AlwaysActiveModules = map[ModuleKey]bool{
	ModuleRules:   true,
	ModuleWelcome: true,
}

var DefaultModuleStates = map[ModuleKey]bool{
	ModuleModeration:       true,
	ModuleAutomod:          true,
	ModuleTickets:          true,
	ModuleLogs:             true,
	ModuleLevels:           true,
	ModuleRules:            true,
	ModuleWelcome:          true,
	ModuleBoost:            true,
	ModuleJoinToCreate:     true,
	ModuleAssistant:        true,
	ModuleAutoroles:        false,
	ModuleTempRoles:        false,
	ModuleMusic:            false,
	ModuleStreamAlerts:     false,
	ModuleGameServerStatus: false,
	ModuleMinigames:        false,
}

var DefaultWhitelistDomains = []string{"modrinth.com"}

const DefaultRulesTitle = "REGLAS OFICIALES DEL SERVIDOR — TFLIVES"

const DefaultRulesMarkdown = `## 1. Disposiciones generales
- **Aceptación:** Al entrar y participar en el servidor aceptas estas reglas, los Términos de Servicio de Discord y las Guías de la Comunidad.
- **Actualizaciones:** Las reglas pueden cambiar sin previo aviso; es responsabilidad de cada miembro mantenerse al día.
- **Criterio del staff:** El equipo puede aplicar sanciones o resolver casos excepcionales según su criterio para proteger a la comunidad y la estabilidad del servidor.
- **Idioma:** Usa preferentemente **español o inglés** (y respeta el propósito de cada canal).

## 2. Convivencia, lenguaje y perfiles
- **Respeto y convivencia:** Trata con respeto a miembros y staff. Se permiten bromas o apodos curiosos **solo con consentimiento mutuo**; si alguien siente fatiga o acoso, debe abrir un ticket.
- **Sin drama ni desprestigio:** Mantén conflictos externos, peleas o *flame wars* fuera de los canales públicos. No difames ni ataques gratuitamente a personas, proyectos u organizaciones.
- **Doxxing y suplantación:** Compartir datos privados sin consentimiento o hacerse pasar por staff/otros miembros conlleva sanción grave (hasta baneo permanente).
- **Perfiles limpios:** Nombres, avatares, banners, estados y *"Sobre mí"* no pueden incluir NSFW, discursos de odio, símbolos ofensivos ni enlaces maliciosos.

## 3. Chats, spam y enlaces
- **Uso de canales:** Respeta el tema de cada canal (general, soporte, comandos, etc.).
- **Spam y flood:** Prohibido el spam, *flood* o repetir mensajes. Las mayúsculas y emojis se toleran como expresión mientras no se excedan.
- **Enlaces y autopromoción:** Prohibidos los enlaces externos, invitaciones, promos de canales/redes, servidores de amigos, tiendas o servicios comerciales sin autorización.
  - **Excepción de mods:** Se permiten enlaces/menciones a **mods** (ej. ` + "`modrinth.com`" + `) cuando sean recomendaciones legítimas y no spam/publicidad encubierta.

## 4. Menciones, DMs y tickets
- **Sin pings masivos ni a staff:** Prohibido hacer ping masivo o ping/DM a staff para soporte normal; usa los canales o tickets.
- **Paciencia y DMs no solicitados:** El soporte es por disponibilidad. No insistas con pings ni envíes DMs pidiendo ayuda sin permiso previo.
- **Uso de tickets:** No abras dos tickets por el mismo problema.

## 5. Voz y transmisión en vivo
- **Etiqueta en voz:** Aplica las mismas normas de convivencia que en texto. Evita molestar a otros con ruido excesivo, *earrape*, *soundboards* o moduladores usados para fastidiar.
- **Compartir pantalla:** Prohibido transmitir contenido NSFW, ofensivo o malicioso.

## 6. Seguridad, evasión y contenido prohibido
- **Cero NSFW / gore:** Estrictamente prohibido en todo el servidor. **No existe ni existirá ningún canal NSFW.**
- **Seguridad y malware:** Prohibido distribuir *token grabbers*, *phishing* o enlaces engañosos por chat, perfil o DM.
- **Multicuentas y evasión:** Usar cuentas secundarias para evadir sanciones o meter bots no autorizados se sanciona con severidad (desde *softban* hasta baneo permanente).

## 7. Política de sanciones y cuentas comprometidas
- **Escala habitual:** *Warn*, *timeout* y *softban* en casos extremos (con motivo válido).
- **Casos graves:** Desde *softban* hasta baneo permanente según gravedad y reincidencia.
- **Cuentas comprometidas (sin excepciones):** Si una cuenta fue hackeada/comprometida (ej. spam masivo de enlaces/estafas), se aplica **softban / baneo de expulsión** para limpiar sin bloquear el reingreso futuro si el dueño recupera la cuenta.`

type TicketCategoryKey string

const (
	TicketGeneral      TicketCategoryKey = "general"
	TicketReports      TicketCategoryKey = "reports"
	TicketBugs         TicketCategoryKey = "bugs"
	TicketPayments     TicketCategoryKey = "payments"
	TicketPartnerships TicketCategoryKey = "partnerships"
)

type TicketCategoryMeta struct {
	Key             TicketCategoryKey
	LabelEs         string
	LabelEn         string
	DescriptionEs   string
	DescriptionEn   string
	Emoji           string
	AlwaysPingStaff bool
}

var TicketCategories = []TicketCategoryMeta{
	{
		Key:             TicketGeneral,
		LabelEs:         "Soporte General y Otros",
		LabelEn:         "General Support & Others",
		DescriptionEs:   "Dudas generales, ayuda técnica o consultas varias.",
		DescriptionEn:   "General questions, technical help, or other inquiries.",
		Emoji:           "💬",
		AlwaysPingStaff: false,
	},
	{
		Key:             TicketReports,
		LabelEs:         "Reportes y Apelaciones",
		LabelEn:         "Reports & Appeals",
		DescriptionEs:   "Reporta usuarios o apela una sanción del servidor.",
		DescriptionEn:   "Report users or appeal a server sanction.",
		Emoji:           "🛡️",
		AlwaysPingStaff: true,
	},
	{
		Key:             TicketBugs,
		LabelEs:         "Bugs y Errores",
		LabelEn:         "Bugs & Errors",
		DescriptionEs:   "Informa de fallos en servidores, mods o Discord.",
		DescriptionEn:   "Report issues with servers, mods, or Discord.",
		Emoji:           "🐛",
		AlwaysPingStaff: false,
	},
	{
		Key:             TicketPayments,
		LabelEs:         "Compras y Pagos",
		LabelEn:         "Purchases & Payments",
		DescriptionEs:   "Soporte con pedidos, rangos, facturas o reembolsos.",
		DescriptionEn:   "Help with orders, ranks, invoices, or refunds.",
		Emoji:           "💳",
		AlwaysPingStaff: true,
	},
	{
		Key:             TicketPartnerships,
		LabelEs:         "Alianzas y Postulaciones",
		LabelEn:         "Partnerships & Applications",
		DescriptionEs:   "Propuestas de alianza, creadores o postulaciones al staff.",
		DescriptionEn:   "Partnership proposals, creators, or staff applications.",
		Emoji:           "🤝",
		AlwaysPingStaff: true,
	},
}

func GetTicketCategoryMeta(key string) TicketCategoryMeta {
	for _, c := range TicketCategories {
		if string(c.Key) == key {
			return c
		}
	}
	return TicketCategories[0]
}
