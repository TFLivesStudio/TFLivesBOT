package assistant

type BuiltinIntent struct {
	ID        string
	Category  string
	Priority  int
	Keywords  []string
	OpenersES []string
	OpenersEN []string
	CoresES   []string
	CoresEN   []string
	ClosersES []string
	ClosersEN []string
}

var (
	defaultOpenersES = []string{"", "¡Claro que sí! ", "¡Con gusto! ", "Te cuento: ", "¡Oye, buena pregunta! ", "¡Aquí estoy para ti! "}
	defaultOpenersEN = []string{"", "Of course! ", "Happy to help! ", "Here you go: ", "Oh, great question! ", "I got you! "}
	defaultClosersES = []string{"", " Si necesitas algo más, aquí ando 💙", " ¿Te sirvió o te ayudo con otra cosa? ✨", " Cualquier cosa me vuelves a etiquetar y listo.", " ¡Gracias por preguntar!"}
	defaultClosersEN = []string{"", " Let me know if you need anything else! 💙", " Hope that helps! Need anything else? ✨", " Just ping me again anytime.", " Always happy to chat!"}
	noAffix          = []string{""}
)

var BuiltinIntents = []BuiltinIntent{
	{
		ID: "greeting", Category: "general", Priority: 10,
		Keywords:  []string{"hola", "holi", "holaa", "holis", "wenas", "buenas", "que tal", "que onda", "saludos", "hello", "hey", "hi", "hiya", "sup", "yo", "howdy"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡Holaa! Soy **Nori**, la mascota oficial de TFLives 💙 ¿Cómo va tu día? ¿En qué te echo una mano?",
			"¡Buenas! Qué gusto verte por aquí ✨ Soy Nori, ¿necesitas ayuda con algo o solo venías a saludar?",
			"¡Hey! Presente y lista para ayudar (o para charlar un rato) 💙 ¿Qué cuentas?",
			"¡Holis! Nori al habla 🌸 Dime qué necesitas y lo vemos enseguida.",
		},
		CoresEN: []string{
			"Hey there! I am **Nori**, the official mascot of TFLives 💙 How is your day going? What can I help with?",
			"Hello! So nice to see you around ✨ Need a hand with anything or just stopping by to say hi?",
			"Hiya! Nori reporting in and ready to help (or just chat!) 💙 What is up?",
			"Hey! Glad you popped in 🌸 Tell me what you need and we will sort it out.",
		},
	},
	{
		ID: "good_morning", Category: "general", Priority: 15,
		Keywords:  []string{"buenos dias", "buen dia", "good morning", "gm", "morning"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡Buenos días! ☀️ Espero que arranques el día con café, buena vibra y cero bugs.",
			"¡Buen día! 💙 Aquí ya estoy despierta cuidando TFLives para que tengas una jornada genial.",
		},
		CoresEN: []string{
			"Good morning! ☀️ Wishing you a smooth day with coffee, good vibes, and zero bugs.",
			"Morning! 💙 Already awake and watching over TFLives so you have an awesome day.",
		},
	},
	{
		ID: "good_afternoon", Category: "general", Priority: 15,
		Keywords:  []string{"buenas tardes", "good afternoon", "buena tarde"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¡Buenas tardes! 🌤️ ¿Qué tal va la mitad del día? Aquí sigo lista para ayudarte."},
		CoresEN:   []string{"Good afternoon! 🌤️ How is the day treating you so far? Here whenever you need a hand!"},
	},
	{
		ID: "good_night", Category: "general", Priority: 16,
		Keywords:  []string{"buenas noches", "a dormir", "me voy a dormir", "good night", "gn", "sleep well", "sweet dreams"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¡Buenas noches! 🌙 Descansa rico y sueña con diamantes en Minecraft. ¡Aquí te cuido el server!"},
		CoresEN:   []string{"Good night! 🌙 Get some great rest and dream of diamonds. I will watch the server!"},
	},
	{
		ID: "farewell", Category: "general", Priority: 14,
		Keywords:  []string{"adios", "chao", "chau", "bye", "goodbye", "see ya", "nos vemos", "hasta luego", "me voy", "me retiro", "cya", "laters"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡Hasta luego! Cuídate mucho y regresa cuando quieras, aquí te guardo tu asiento en TFLives 💙",
			"¡Chao! No te olvides de tomar agua y nos leemos pronto 😉💙",
		},
		CoresEN: []string{
			"See you later! Take care and come back anytime, your seat in TFLives is saved 💙",
			"Bye bye! Stay hydrated and catch you soon 😉💙",
		},
	},
	{
		ID: "how_are_you", Category: "general", Priority: 18,
		Keywords:  []string{"como estas", "como te va", "todo bien", "que haces", "como andas", "how are you", "how r u", "what are you doing", "wyd", "how is it going", "you good"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡Súper bien! Ahora funcionando en **Go** con poquísima RAM y mucho corazón 💙 ¿Y tú qué tal?",
			"¡Excelente! Revisando que nadie haga spam y esperando mi café virtual ☕ ¿Cómo vas tú?",
		},
		CoresEN: []string{
			"Doing awesome! Running super lean on **Go** with tiny RAM and a huge heart 💙 How about you?",
			"Pretty great! Watching out for spam and waiting for virtual coffee ☕ How are you?",
		},
	},
	{
		ID: "thanks", Category: "general", Priority: 16,
		Keywords:  []string{"gracias", "muchas gracias", "te agradezco", "graciass", "mil gracias", "thx", "thanks", "thank you", "tysm", "appreciate it", "de nada"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡De nada! Para eso estoy, siempre es un placer ayudarte 💙",
			"¡Un placer! Guárdame un aplauso virtual (o un boost, no me quejo 😉).",
		},
		CoresEN: []string{
			"You are very welcome! Always happy to help 💙",
			"My pleasure! Feel free to send virtual applause (or a server boost 😉).",
		},
	},
	{
		ID: "sorry", Category: "general", Priority: 15,
		Keywords:  []string{"perdon", "lo siento", "disculpa", "mala mia", "sorry", "my bad", "apologies", "forgive me"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¡No pasa nada! Todos nos equivocamos de vez en cuando 💙 Aquí no guardo rencores."},
		CoresEN:   []string{"No worries at all! Everybody slips up sometimes 💙 I do not hold grudges."},
	},
	{
		ID: "identity", Category: "general", Priority: 22,
		Keywords:  []string{"quien eres", "que eres", "como te llamas", "tu nombre", "presentate", "who are you", "what are you", "your name", "about nori", "quien te creo", "who made you"},
		OpenersES: noAffix, OpenersEN: noAffix,
		CoresES:   []string{"Soy **Nori v3**, la mascota oficial de **TFLives** 💙 Escrita en **Go** para volar en rendimiento y usar poquísima RAM. Ayudo con tickets, reglas, moderación, automod, niveles, voz temporal y tarjetas PNG — ¡y siempre en ES o EN!"},
		CoresEN:   []string{"I am **Nori v3**, the official mascot of **TFLives** 💙 Built in **Go** for blazing performance and tiny RAM usage. I handle tickets, rules, moderation, automod, levels, temp voice rooms, and custom PNG cards in ES/EN!"},
	},
	{
		ID: "nori_features", Category: "general", Priority: 21,
		Keywords: []string{"que puedes hacer", "que sabes hacer", "comandos", "funciones", "ayuda general", "what can you do", "commands", "features", "capabilities"},
		CoresES:  []string{"Puedo ayudarte con **Tickets** (5 categorías + HTML), **Reglas**, **Moderación**, **Automod** (`modrinth.com`), **Niveles y Top 10**, **Voz Join-to-Create** con botones, **Tarjetas PNG** de bienvenida y boost, además de moneda, dados (`2d6`), bola 8, piedra/papel/tijera, selector y mates (`15 * 4 + 2`) ✨"},
		CoresEN:  []string{"I handle **Tickets** (5 categories + HTML), **Rules**, **Moderation**, **Automod** (`modrinth.com`), **Levels & Top 10**, **Join-to-Create** voice controls, **Custom PNG cards**, plus coin flip, dice (`2d6`), 8-ball, rock-paper-scissors, chooser, and math (`15 * 4 + 2`) ✨"},
	},
	{
		ID: "favorite_color", Category: "general", Priority: 19,
		Keywords:  []string{"color favorito", "tu color", "favorite color", "what color"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"Mi color favorito es **`#509efc`** — un azul brillante que combina con todo en TFLives 💙"},
		CoresEN:   []string{"My favorite color is **`#509efc`** — a bright sky blue that matches every embed 💙"},
	},
	{
		ID: "existential", Category: "general", Priority: 17,
		Keywords:  []string{"eres real", "tienes sentimientos", "eres humana", "eres una ia", "duermes", "cuantos anos tienes", "tu edad", "are you real", "have feelings", "are you human", "are you ai", "do you sleep", "how old are you"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"No duermo ni uso una IA externa pesada: soy puro ingenio ligero en **Go**, cuidando TFLives con ~15-25 MB de RAM y todo el cariño digital 💙"},
		CoresEN:   []string{"I do not sleep and I need no heavy external AI: pure lightweight **Go** magic running TFLives on ~15-25 MB of RAM 💙"},
	},
	{
		ID: "compliment", Category: "general", Priority: 17,
		Keywords:  []string{"buen bot", "buena bot", "eres genial", "me encantas", "pro", "crack", "genia", "good bot", "best bot", "you rock", "awesome", "amazing", "love this bot", "great job"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¡Aww, gracias! Así hasta me suben los FPS del corazón 💙",
			"¡Basta que me sonrojo en `#509efc`! Gracias por la buena energía ✨",
		},
		CoresEN: []string{
			"Aww, thank you! You just boosted my heart FPS 💙",
			"Stop it, I am blushing in `#509efc`! Thanks for the sweet energy ✨",
		},
	},
	{
		ID: "playful_tease", Category: "fun", Priority: 18,
		Keywords:  []string{"eres tonta", "tonta", "boba", "no sirves", "bot malo", "eres fea", "callate", "stupid bot", "bad bot", "you suck", "dumb bot", "shut up", "useless"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"Uy, qué carácter… y aun así aquí sigo cuidando tu servidor en ~15 MB de RAM. ¡Valórame un poquito! 😏💙"},
		CoresEN:   []string{"Ooh, spicy today… and yet here I am running your server cleanly on ~15 MB of RAM. Show a little love! 😏💙"},
	},
	// --- Las 7 secciones de las Reglas Oficiales de TFLives ---
	{
		ID: "rules_overview", Category: "rules", Priority: 24,
		Keywords: []string{"regla", "reglas", "normas", "prohibido", "se puede", "guidelines", "rules", "rule", "allowed", "forbidden"},
		CoresES:  []string{"Las **Reglas Oficiales de TFLives** se resumen en: respeto mutuo, cero drama/doxxing, sin spam ni autopromoción (excepción: mods legítimos como `modrinth.com`), sin pings masivos al staff, buena etiqueta en voz, **cero NSFW/gore** y cero malware/evasión. ¡Revisa el canal oficial de reglas para leerlas completas!"},
		CoresEN:  []string{"The **Official TFLives Rules** cover: mutual respect, no drama/doxxing, no spam or promo links (exception: legit mods like `modrinth.com`), no mass-pinging staff, polite voice etiquette, **strictly zero NSFW/gore**, and zero malware/evasion. Check the official rules channel for the full list!"},
	},
	{
		ID: "rules_respect_drama", Category: "rules", Priority: 25,
		Keywords: []string{"respeto", "acoso", "pelea", "drama", "flame", "difamar", "insulto", "broma pesada", "harassment", "respect", "flame war"},
		CoresES:  []string{"Según la **Regla 2 (Convivencia)**: trata con respeto a miembros y staff. Bromas o apodos solo **con consentimiento mutuo**. Si sientes acoso o fatiga, abre un ticket y mantén los conflictos fuera de los canales públicos."},
		CoresEN:  []string{"Under **Rule 2 (Community Conduct)**: treat everyone respectfully. Jokes or nicknames are fine **only with mutual consent**. Keep drama out of public channels and open a ticket if you feel harassed."},
	},
	{
		ID: "rules_doxxing_impersonation", Category: "rules", Priority: 27,
		Keywords: []string{"doxxing", "doxear", "datos privados", "suplantacion", "hacerse pasar", "impersonation", "private info", "perfil"},
		CoresES:  []string{"Según la **Regla 2**: el **doxxing** y la **suplantación** de staff u otros miembros conllevan sanción grave (hasta baneo permanente). También mantén nombres, avatares, banners y *" + "\"Sobre mí\"" + "* limpios."},
		CoresEN:  []string{"Under **Rule 2**: **doxxing** and **impersonating** staff or members lead to severe sanctions (up to permanent ban). Keep usernames, avatars, banners, and bios clean!"},
	},
	{
		ID: "rules_nsfw_safety", Category: "rules", Priority: 28,
		Keywords: []string{"nsfw", "gore", "contenido adulto", "canal nsfw", "malware", "token grabber", "phishing", "virus", "grabber"},
		CoresES:  []string{"Según la **Regla 6**: **NO existe ni existirá ningún canal NSFW** en TFLives. El contenido NSFW/gore, *token grabbers*, *phishing* y enlaces maliciosos están estrictamente prohibidos en chat, perfil y DM."},
		CoresEN:  []string{"Under **Rule 6**: there is **NO NSFW channel and there never will be one** in TFLives. NSFW/gore, token grabbers, phishing, and malicious links are strictly banned everywhere (chat, profiles, and DMs)."},
	},
	{
		ID: "rules_links_promo", Category: "rules", Priority: 25,
		Keywords: []string{"enlace", "enlaces", "link", "links", "autopromo", "promocion", "publicidad", "invitacion", "self promo", "invite link", "advertising"},
		CoresES:  []string{"Según la **Regla 3**: están prohibidos los enlaces externos, invitaciones de Discord y la autopromoción sin permiso. **Excepción:** enlaces legítimos a mods (ej. `modrinth.com`) si no son spam."},
		CoresEN:  []string{"Under **Rule 3**: external links, Discord invites, and self-promotion are blocked without approval. **Exception:** legitimate mod recommendations (like `modrinth.com`) as long as they are not spam."},
	},
	{
		ID: "rules_pings_dm", Category: "rules", Priority: 25,
		Keywords: []string{"ping staff", "etiquetar staff", "dm staff", "mensaje directo", "no me responden", "pinging staff", "dm admin", "unsolicited dm"},
		CoresES:  []string{"Según la **Regla 4**: no hagas pings masivos ni envíes DMs/pings directos al staff para soporte normal. El soporte funciona por disponibilidad — abre un **ticket** y ten paciencia 💙"},
		CoresEN:  []string{"Under **Rule 4**: please avoid mass pings or DMing/pinging staff directly for regular support. Open a **ticket** and give the team a little time to reply 💙"},
	},
	{
		ID: "rules_voice_etiquette", Category: "rules", Priority: 25,
		Keywords: []string{"earrape", "soundboard", "ruido", "compartir pantalla", "screen share", "modulador", "voice rules", "etiqueta en voz"},
		CoresES:  []string{"Según la **Regla 5 (Voz)**: las mismas normas de respeto aplican en voz. Evita ruido excesivo, *earrape*, *soundboards* molestos o moduladores para fastidiar, y nunca compartas pantalla con contenido NSFW u ofensivo."},
		CoresEN:  []string{"Under **Rule 5 (Voice)**: the same respect rules apply in voice chat. Avoid earrape, annoying soundboards, or disruptive voice changers, and never stream NSFW or malicious content."},
	},
	{
		ID: "rules_alt_evasion", Category: "rules", Priority: 26,
		Keywords: []string{"multicuenta", "multicuentas", "alt", "evasion", "evadir", "cuenta secundaria", "meter bot", "ban evasion"},
		CoresES:  []string{"Según la **Regla 6**: usar cuentas secundarias para evadir sanciones o meter bots no autorizados se sanciona con severidad (desde *softban* hasta baneo permanente)."},
		CoresEN:  []string{"Under **Rule 6**: using alternate accounts to evade sanctions or adding unauthorized bots is severely sanctioned (from softban up to permanent ban)."},
	},
	{
		ID: "rules_compromised_accounts", Category: "moderation", Priority: 27,
		Keywords: []string{"cuenta comprometida", "cuenta hackeada", "hackearon", "softban", "compromised account", "hacked account", "got hacked"},
		CoresES:  []string{"Según la **Regla 7**: si una cuenta fue **hackeada/comprometida** (ej. enviando spam/scam masivo), aplicamos **softban / expulsión de limpieza** sin bloquear el reingreso futuro si su dueño la recupera y asegura."},
		CoresEN:  []string{"Under **Rule 7**: if an account is **hacked/compromised** (e.g. mass spam/scam), we apply a **softban / cleanup action** so the real owner can rejoin once the account is secured."},
	},
	// --- Módulos TFLives ---
	{
		ID: "ticket_help", Category: "general", Priority: 23,
		Keywords: []string{"ticket", "tickets", "soporte", "atencion", "hablar con staff", "reportar", "apelar", "alianza", "postularme", "support", "appeal", "report user", "partnership", "apply staff"},
		CoresES:  []string{"Para abrir un **ticket**, elige una de las 5 categorías en el panel: **Soporte General y Otros**, **Reportes y Apelaciones**, **Bugs y Errores**, **Compras y Pagos** o **Alianzas y Postulaciones**. Máximo **3 tickets abiertos** a la vez y **no abras dos por el mismo problema**."},
		CoresEN:  []string{"To open a **ticket**, pick one of the 5 categories in the support panel: **General Support & Others**, **Reports & Appeals**, **Bugs & Errors**, **Purchases & Payments**, or **Partnerships & Applications**. Max **3 open tickets** at once, and no duplicates!"},
	},
	{
		ID: "payments_help", Category: "payments", Priority: 24,
		Keywords: []string{"compra", "comprar", "pago", "pagar", "tienda", "factura", "reembolso", "pedido", "rango vip", "purchase", "payment", "buy", "store", "refund", "invoice", "order"},
		CoresES:  []string{"Para **compras, pagos, facturas o reembolsos**, abre un ticket en **Compras y Pagos** con tu ID de pedido. Nunca compartas datos bancarios ni contraseñas en canales públicos."},
		CoresEN:  []string{"For **purchases, payments, invoices, or refunds**, open a ticket under **Purchases & Payments** with your order ID. Never share billing info in public channels."},
	},
	{
		ID: "bugs_help", Category: "bugs", Priority: 25,
		Keywords: []string{"bug", "bugs", "error", "errores", "crash", "crashea", "crasheo", "se cierra", "falla", "fallo", "no funciona", "pantalla negra", "broken", "glitch", "issue", "not working", "lag"},
		CoresES:  []string{"Para reportar un **bug o crash**, abre un ticket de **Bugs y Errores** con: **1)** dónde pasó, **2)** pasos para reproducirlo y **3)** tu `latest.log`, crash report o captura si la tienes 🐛"},
		CoresEN:  []string{"To report a **bug or crash**, open a **Bugs & Errors** ticket with: **1)** where it happened, **2)** steps to reproduce it, and **3)** your `latest.log`, crash report, or screenshot 🐛"},
	},
	{
		ID: "modrinth_mods", Category: "general", Priority: 22,
		Keywords: []string{"modrinth", "mod", "mods", "modpack", "fabric", "forge", "neoforge", "shader", "shaders", "resource pack", "texturas", "descargar mod", "curseforge", "sodium", "iris"},
		CoresES:  []string{"Los enlaces legítimos de **modrinth.com** están permitidos en nuestra whitelist de automod para compartir mods, shaders (Iris/Sodium) o modpacks sin spam."},
		CoresEN:  []string{"Legitimate **modrinth.com** links are whitelisted in our automod so you can safely share mods, shaders (Iris/Sodium), or modpacks without spam."},
	},
	{
		ID: "levels_xp", Category: "levels", Priority: 21,
		Keywords: []string{"nivel", "niveles", "xp", "exp", "experiencia", "rank", "rango", "ranking", "top", "top 10", "leaderboard", "subir de nivel", "level", "levels", "rank up"},
		CoresES:  []string{"Ganas **XP** al chatear en cualquier canal de texto (con cooldown anti-spam). Usa **`/rank`** o **`/nivel`** para ver tu puesto y próxima meta, y **`/top`** o **`/leaderboard`** para el **Top 10** sin puestos repetidos."},
		CoresEN:  []string{"You earn **XP** by chatting in text channels (with anti-spam cooldown). Run **`/rank`** for your position and next milestone, and **`/top`** or **`/leaderboard`** for the strict **Top 10**."},
	},
	{
		ID: "voice_jtc", Category: "general", Priority: 22,
		Keywords: []string{"voz", "sala", "canal de voz", "join to create", "jtc", "bloquear sala", "limite de usuarios", "renombrar sala", "voice", "voice channel", "vc", "temp voice"},
		CoresES:  []string{"Entra al canal **Join-to-Create** y te creo tu sala temporal (límite por defecto: **5 personas**). En el **chat de texto del canal de voz** te envío botones para **Límite, Renombrar, Bloquear, Ocultar, Permitir amigo, Expulsar y Transferir dueño** 🎙️"},
		CoresEN:  []string{"Join the **Join-to-Create** channel and I spin up your temp voice room (default limit: **5 users**). Inside the **voice channel text chat**, I post buttons for **Limit, Rename, Lock, Hide, Permit friend, Kick, and Transfer Owner** 🎙️"},
	},
	{
		ID: "moderation_info", Category: "moderation", Priority: 21,
		Keywords: []string{"warn", "warns", "advertencia", "timeout", "mute", "silenciar", "ban", "banear", "kick", "sancion", "case", "caso", "sanction"},
		CoresES:  []string{"La moderación habitual usa **`/warn`**, **`/timeout`**, **`/purge`** y **`/clearwarns`** (con motivo obligatorio). **`/kick`, `/ban` y `/softban`** solo pueden ejecutarse en casos confirmados de **cuenta comprometida**."},
		CoresEN:  []string{"Standard moderation uses **`/warn`**, **`/timeout`**, **`/purge`**, and **`/clearwarns`** (mandatory reason). **`/kick`, `/ban`, and `/softban`** are strictly restricted to confirmed **compromised accounts**."},
	},
	{
		ID: "boost_info", Category: "general", Priority: 20,
		Keywords: []string{"boost", "boosts", "boostear", "nitro", "mejorar servidor", "server boost"},
		CoresES:  []string{"¡Cada vez que alguien boostea **TFLives**, le preparo una **tarjeta de agradecimiento en imagen personalizada** con su propio diseño y fondo! 🚀💙"},
		CoresEN:  []string{"Every time someone boosts **TFLives**, I generate a **custom thank-you image card** with its own background and layout! 🚀💙"},
	},
	{
		ID: "welcome_info", Category: "general", Priority: 17,
		Keywords: []string{"bienvenida", "bienvenido", "nuevo aqui", "soy nuevo", "acabo de entrar", "welcome", "im new", "i am new", "just joined"},
		CoresES:  []string{"¡Bienvenido/a a **TFLives**! 💙 Recibimos a cada nuevo miembro con su propia **imagen personalizada**. Revisa las reglas y pregúntame lo que necesites con `@Nori`."},
		CoresEN:  []string{"Welcome to **TFLives**! 💙 Every new member gets a **custom welcome image card**. Check the rules and ping `@Nori` anytime you need help."},
	},
	{
		ID: "dashboard_help", Category: "general", Priority: 20,
		Keywords: []string{"dashboard", "panel web", "configurar nori", "editor de tarjetas", "web panel", "admin panel"},
		CoresES:  []string{"El **Dashboard de Nori** permite activar módulos en vivo, publicar reglas Markdown, arrastrar y editar las tarjetas PNG de **Bienvenidas** y **Boost**, gestionar la whitelist, ver tickets/casos/Top 10 y probar mis respuestas en vivo (Dueño y rol Admin)."},
		CoresEN:  []string{"The **Nori Dashboard** lets the server owner and Admin role toggle modules live, publish Markdown rules, drag-and-drop **Welcome** and **Boost** PNG cards, manage the whitelist, inspect tickets/cases/Top 10, and test my replies live!"},
	},
	{
		ID: "server_ip", Category: "general", Priority: 19,
		Keywords: []string{"ip", "conectar", "entrar al server", "como entro", "minecraft", "java", "bedrock", "server ip", "how to join"},
		CoresES:  []string{"Consulta los datos de conexión actualizados (IP, versión y requisitos) en los canales informativos de **TFLives**. Si tienes problemas al entrar, abre un ticket en **Soporte General y Otros**."},
		CoresEN:  []string{"Check the updated connection details (IP, version, requirements) in the **TFLives** info channels. If you hit any issue joining, open a **General Support & Others** ticket."},
	},
	// --- Diversión, emociones, cultura y vida diaria ---
	{
		ID: "joke", Category: "fun", Priority: 20,
		Keywords:  []string{"chiste", "cuentame un chiste", "broma", "hazme reir", "joke", "tell me a joke", "funny", "make me laugh"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES: []string{
			"¿Qué le dice un bit al otro? *\"Nos vemos en el bus.\"* 😂",
			"¿Por qué los programadores confunden Halloween y Navidad? Porque `OCT 31 == DEC 25` ✨",
			"Entra un paquete UDP a un bar… no sé si le sirvieron algo porque nunca confirmó. 😂",
			"¿Cuál es el colmo de un bot de Discord? Que lo dejen en *seen* en un ticket. 😂💙",
		},
		CoresEN: []string{
			"Why do programmers prefer dark mode? Because light attracts bugs! 😂",
			"I would tell you a UDP joke, but you might not get it. 😂",
			"Why did the Discord bot go to therapy? It had too many unhandled rejections! 💙",
		},
	},
	{
		ID: "fun_fact", Category: "fun", Priority: 19,
		Keywords:  []string{"dato curioso", "curiosidad", "sabias que", "fun fact", "random fact", "tell me a fact"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"💡 **Dato curioso:** Los pulpos tienen tres corazones y su sangre es azul… ¡casi tan azul como mi `#509efc`!"},
		CoresEN:   []string{"💡 **Fun fact:** Octopuses have three hearts and blue blood — almost as blue as my `#509efc`!"},
	},
	{
		ID: "riddle", Category: "fun", Priority: 19,
		Keywords:  []string{"acertijo", "adivinanza", "riddle", "brain teaser"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"🧩 **Acertijo:** Tengo teclas pero no cerraduras, espacio pero no habitaciones, y puedes entrar pero no salir. ¿Qué soy? *(Respuesta: ||un teclado||)*"},
		CoresEN:   []string{"🧩 **Riddle:** I have keys but no locks, space but no room, and you can enter but never leave. What am I? *(Answer: ||a keyboard||)*"},
	},
	{
		ID: "motivation", Category: "general", Priority: 18,
		Keywords:  []string{"motivame", "motivacion", "frase", "inspirame", "motivate", "quote", "inspire me", "encouragement", "animo"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"✨ *No hace falta hacerlo perfecto hoy; con avanzar un poquito ya le ganaste al \"después\".* ¡Tú puedes! 💙"},
		CoresEN:   []string{"✨ *You do not have to be perfect today — even tiny progress beats waiting for later.* You got this! 💙"},
	},
	{
		ID: "bored_fun", Category: "fun", Priority: 15,
		Keywords:  []string{"aburrido", "aburrida", "sin hacer nada", "estoy aburrido", "bored", "im bored", "nothing to do", "entretenme"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¿Aburrido/a? Prueba `@Nori tira 2d6`, `@Nori cara o cruz`, `@Nori piedra`, `@Nori cuéntame un chiste` o sube tu XP rumbo al **Top 10** en `/top` 😉"},
		CoresEN:   []string{"Bored? Try `@Nori roll 2d6`, `@Nori flip a coin`, `@Nori rock`, `@Nori tell me a joke`, or climb the **Top 10** on `/top` 😉"},
	},
	{
		ID: "mood_sad", Category: "general", Priority: 17,
		Keywords:  []string{"estoy triste", "mal dia", "me siento mal", "cansado", "cansada", "estresado", "ansiedad", "sad", "bad day", "tired", "stressed", "feeling down", "anxious"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"Siento mucho que hoy sea un día pesado 💙 Tómate un respiro, toma algo rico y recuerda que aquí siempre hay buena compañía. ¡Ánimo!"},
		CoresEN:   []string{"I am really sorry today feels heavy 💙 Take a breather, grab a comforting drink, and remember you are welcome here."},
	},
	{
		ID: "mood_happy", Category: "general", Priority: 16,
		Keywords:  []string{"estoy feliz", "que alegria", "logre", "gane", "vamos", "im happy", "great day", "so happy", "yay", "lets go", "poggers", "gg"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¡Esooo! Me encanta verte con esa energía ✨ ¡A celebrar las buenas noticias!"},
		CoresEN:   []string{"Yasss! I love that energy ✨ Time to celebrate the good vibes!"},
	},
	{
		ID: "birthday", Category: "fun", Priority: 20,
		Keywords:  []string{"cumpleanos", "cumplo anos", "mi cumple", "birthday", "my bday", "bday"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"🎉🎂 **¡FELIZ CUMPLEAÑOS!** Que tengas un día increíble, lleno de pastel, risas y buena gente en TFLives 💙✨"},
		CoresEN:   []string{"🎉🎂 **HAPPY BIRTHDAY!** Wishing you an amazing day full of cake, laughter, and great vibes in TFLives 💙✨"},
	},
	{
		ID: "coding_tech", Category: "general", Priority: 15,
		Keywords: []string{"programar", "programacion", "codigo", "golang", "typescript", "javascript", "node", "python", "postgres", "coding", "code", "programming"},
		CoresES:  []string{"¡Tema favorito! Yo misma estoy hecha en **Go + discordgo + PostgreSQL** — un solo binario súper rápido y ligero 💙 ¿Qué estás construyendo?"},
		CoresEN:  []string{"Favorite topic! I am built with **Go + discordgo + PostgreSQL** — a single super fast, lightweight binary 💙 What are you building?"},
	},
	{
		ID: "gaming_general", Category: "fun", Priority: 14,
		Keywords: []string{"jugar", "juego", "juegos", "fps", "ping alto", "gaming", "videojuego", "steam", "valorant", "fortnite", "roblox"},
		CoresES:  []string{"¡Si buscas gente para echar partidas, crea una sala temporal en **Join-to-Create**! Y si hay lag o errores, cuéntanos en **Bugs y Errores** 🎮"},
		CoresEN:  []string{"Looking for squadmates? Spin up a temp room in **Join-to-Create**! And if you hit lag or bugs, open a note in **Bugs & Errors** 🎮"},
	},
	{
		ID: "food_coffee", Category: "fun", Priority: 13,
		Keywords:  []string{"cafe", "comida", "hambre", "pizza", "tacos", "agua", "coffee", "food", "hungry", "water", "tea", "snack"},
		OpenersES: noAffix, OpenersEN: noAffix, ClosersES: noAffix, ClosersEN: noAffix,
		CoresES:   []string{"¡Yo vivo a base de electricidad y datos, aunque un café virtual siempre cae bien! ☕💙"},
		CoresEN:   []string{"I run on electricity and data, though a virtual coffee always hits the spot! ☕💙"},
	},
}

var (
	fallbackQuestionES = []string{
		"Mmm, ¡interesante pregunta! No tengo ese dato exacto guardado todavía, pero dime un poquito más de contexto o abre un ticket si es algo del servidor 💙",
		"Esa me pilló desprevenida 😅 Prueba preguntándome con otras palabras, o pide `@Nori bola 8` si quieres mi veredicto del destino ✨",
	}
	fallbackExclES = []string{
		"¡Me encanta esa energía! ✨ ¿Me cuentas un poco más o necesitas ayuda con algo de TFLives?",
		"¡Wooo! Buena vibra recibida al 100% 💙",
	}
	fallbackGenES = []string{
		"¡Te leo! Puedes preguntarme sobre **reglas, tickets, niveles, voz temporal, bienvenidas, mods** — o probar `@Nori tira 2d6`, `@Nori 15 * 4 + 2` o `@Nori cuéntame un chiste` 💙",
		"¡Aquí estoy! Si buscas algo concreto, prueba palabras clave como *ticket*, *reglas*, *nivel*, *voz*, *bugs*, *boost* o *modrinth*.",
	}
	fallbackQuestionEN = []string{
		"Ooh, interesting question! I do not have that exact answer saved yet — try rephrasing, ask `@Nori 8ball`, or open a ticket if it is server-related 💙",
		"You caught me off guard there 😅 I do not know that exact one yet, though staff can help in a ticket anytime!",
	}
	fallbackExclEN = []string{
		"I love that energy! ✨ Tell me more or let me know if you need help with anything in TFLives.",
		"Woohoo! Good vibes received at 100% 💙",
	}
	fallbackGenEN = []string{
		"I hear you! Ask me about **rules, tickets, levels, voice rooms, custom cards, or mods** — or try `@Nori roll 2d6`, `@Nori 15 * 4 + 2`, or `@Nori tell me a joke` 💙",
		"Right here! Try words like *ticket*, *rules*, *level*, *voice*, *bug*, *boost*, or *modrinth* for instant answers.",
	}
)
