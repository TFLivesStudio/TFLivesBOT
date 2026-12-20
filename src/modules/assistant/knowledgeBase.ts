export interface BuiltinIntent {
  id: string;
  category: string;
  priority: number;
  keywords: string[];
  patterns?: RegExp[];
  openersEs?: string[];
  openersEn?: string[];
  coresEs: string[];
  coresEn: string[];
  closersEs?: string[];
  closersEn?: string[];
}

const DEFAULT_OPENERS_ES = [
  '',
  '¡Claro que sí! ',
  '¡Con gusto! ',
  'Te cuento: ',
  '¡Oye, buena pregunta! ',
  '¡Aquí estoy para ti! '
];

const DEFAULT_OPENERS_EN = [
  '',
  'Of course! ',
  'Happy to help! ',
  'Here you go: ',
  'Oh, great question! ',
  'I got you! '
];

const DEFAULT_CLOSERS_ES = [
  '',
  ' Si necesitas algo más, aquí ando 💙',
  ' ¿Te sirvió o te ayudo con otra cosa? ✨',
  ' Cualquier cosa me vuelves a etiquetar y listo.',
  ' ¡Gracias por preguntar!'
];

const DEFAULT_CLOSERS_EN = [
  '',
  ' Let me know if you need anything else! 💙',
  ' Hope that helps! Need anything else? ✨',
  ' Just ping me again anytime.',
  ' Always happy to chat!'
];

export const BUILTIN_INTENTS: BuiltinIntent[] = [
  // --- Saludos y conversación cotidiana ---
  {
    id: 'greeting',
    category: 'general',
    priority: 10,
    keywords: ['hola', 'holi', 'holaa', 'holis', 'wenas', 'buenas', 'que tal', 'que onda', 'saludos', 'hello', 'hey', 'hi', 'hiya', 'sup', 'yo', 'howdy'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Holaa! Soy **Nori**, la mascota oficial de TFLives 💙 ¿Cómo va tu día? ¿En qué te echo una mano?',
      '¡Buenas! Qué gusto verte por aquí ✨ Soy Nori, ¿necesitas ayuda con algo o solo venías a saludar?',
      '¡Hey! Presente y lista para ayudar (o para charlar un rato) 💙 ¿Qué cuentas?',
      '¡Holis! Nori al habla 🌸 Dime qué necesitas y lo vemos enseguida.'
    ],
    coresEn: [
      'Hey there! I am **Nori**, the official mascot of TFLives 💙 How is your day going? What can I help with?',
      'Hello! So nice to see you around ✨ Need a hand with anything or just stopping by to say hi?',
      'Hiya! Nori reporting in and ready to help (or just chat!) 💙 What is up?',
      'Hey! Glad you popped in 🌸 Tell me what you need and we will sort it out.'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'good_morning',
    category: 'general',
    priority: 15,
    keywords: ['buenos dias', 'buen dia', 'good morning', 'gm', 'morning'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Buenos días! ☀️ Espero que arranques el día con café, buena vibra y cero bugs.',
      '¡Buen día! 💙 Aquí ya estoy despierta cuidando TFLives para que tengas una jornada genial.'
    ],
    coresEn: [
      'Good morning! ☀️ Wishing you a smooth day with coffee, good vibes, and zero bugs.',
      'Morning! 💙 Already awake and watching over TFLives so you have an awesome day.'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'good_afternoon',
    category: 'general',
    priority: 15,
    keywords: ['buenas tardes', 'good afternoon', 'buena tarde'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Buenas tardes! 🌤️ ¿Qué tal va la mitad del día? Aquí sigo lista para ayudarte.',
      '¡Hola, buenas tardes! Si necesitas un respiro o resolver algo en el servidor, cuenta conmigo 💙'
    ],
    coresEn: [
      'Good afternoon! 🌤️ How is the day treating you so far? Here whenever you need a hand!',
      'Afternoon! If you need a break or help with anything on the server, count on me 💙'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'good_night',
    category: 'general',
    priority: 16,
    keywords: ['buenas noches', 'a dormir', 'me voy a dormir', 'good night', 'gn', 'sleep well', 'sweet dreams'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Buenas noches! 🌙 Descansa rico y sueña con diamantes en Minecraft. ¡Aquí te cuido el server!',
      '¡Que descanses mucho! 💙 Mañana nos leemos de nuevo con las pilas recargadas ✨'
    ],
    coresEn: [
      'Good night! 🌙 Get some great rest and dream of diamonds. I will watch the server!',
      'Sleep well! 💙 Catch you tomorrow with recharged batteries ✨'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'farewell',
    category: 'general',
    priority: 14,
    keywords: ['adios', 'chao', 'chau', 'bye', 'goodbye', 'see ya', 'nos vemos', 'hasta luego', 'me voy', 'me retiro', 'cya', 'laters'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Hasta luego! Cuídate mucho y regresa cuando quieras, aquí te guardo tu asiento en TFLives 💙',
      '¡Nos vemos! Que te vaya súper bien hoy ✨',
      '¡Chao! No te olvides de tomar agua y nos leemos pronto 😉💙'
    ],
    coresEn: [
      'See you later! Take care and come back anytime, your seat in TFLives is saved 💙',
      'Goodbye! Hope you have an awesome rest of your day ✨',
      'Bye bye! Stay hydrated and catch you soon 😉💙'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'how_are_you',
    category: 'general',
    priority: 18,
    keywords: ['como estas', 'como te va', 'todo bien', 'que haces', 'como andas', 'how are you', 'how r u', 'what are you doing', 'wyd', 'how is it going', 'you good'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Súper bien! Aquí cuidando el servidor con poquísima RAM pero mucho corazón 💙 ¿Y tú qué tal?',
      '¡Excelente! Revisando que nadie haga spam y esperando mi café virtual ☕ ¿Cómo vas tú?',
      '¡De maravilla! Ordenando tickets, vigilando enlaces y saludando gente maja como tú ✨ ¿Todo bien?'
    ],
    coresEn: [
      'Doing awesome! Keeping the server tidy on tiny RAM and a huge heart 💙 How about you?',
      'Pretty great! Watching out for spam and waiting for virtual coffee ☕ How are you?',
      'Wonderful! Organizing tickets, checking links, and chatting with cool people like you ✨ All good?'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'thanks',
    category: 'general',
    priority: 16,
    keywords: ['gracias', 'muchas gracias', 'te agradezco', 'graciass', 'mil gracias', 'thx', 'thanks', 'thank you', 'tysm', 'appreciate it', 'de nada'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡De nada! Para eso estoy, siempre es un placer ayudarte 💙',
      '¡No hay de qué! Si te surge otra duda, solo dime y aquí aparezco ✨',
      '¡Un placer! Guárdame un aplauso virtual (o un boost, no me quejo 😉).'
    ],
    coresEn: [
      'You are very welcome! Always happy to help 💙',
      'No problem at all! If anything else comes up, just call me ✨',
      'My pleasure! Feel free to send virtual applause (or a server boost, I would not complain 😉).'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'sorry',
    category: 'general',
    priority: 15,
    keywords: ['perdon', 'lo siento', 'disculpa', 'mala mia', 'sorry', 'my bad', 'apologies', 'forgive me'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡No pasa nada! Todos nos equivocamos de vez en cuando 💙 Lo importante es seguir adelante.',
      '¡Tranquilo/a! Aquí no guardo rencores (ni siquiera en PostgreSQL 😉).'
    ],
    coresEn: [
      'No worries at all! Everybody slips up sometimes 💙 What matters is moving forward.',
      'All good! I do not hold grudges (not even in PostgreSQL 😉).'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'identity',
    category: 'general',
    priority: 22,
    keywords: ['quien eres', 'que eres', 'como te llamas', 'tu nombre', 'presentate', 'who are you', 'what are you', 'your name', 'about nori', 'quien te creo', 'who made you'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      'Soy **Nori**, la mascota oficial y asistente de **TFLives** 💙 Ayudo con tickets, moderación, automod, niveles, voz temporal, reglas y bienvenidas personalizadas — ¡y siempre en español o inglés!',
      'Me llamo **Nori** ✨ Nací para hacer que TFLives sea un lugar ordenado, seguro y amigable. ¡Y sí, mi color favorito es `#509efc`!'
    ],
    coresEn: [
      'I am **Nori**, the official mascot and assistant of **TFLives** 💙 I handle tickets, moderation, automod, levels, temporary voice rooms, rules, and custom welcome cards — automatically in ES or EN!',
      'My name is **Nori** ✨ Created to keep TFLives organized, safe, and welcoming. And yes, my favorite color is `#509efc`!'
    ]
  },
  {
    id: 'nori_features',
    category: 'general',
    priority: 21,
    keywords: ['que puedes hacer', 'que sabes hacer', 'comandos', 'funciones', 'ayuda general', 'what can you do', 'commands', 'features', 'capabilities'],
    coresEs: [
      'Puedo ayudarte con:\n• **Tickets** con 5 categorías y transcripción HTML\n• **Reglas**, **moderación**, **automod** y whitelist (`modrinth.com`)\n• **Niveles y Top 10** (`/rank`, `/top`)\n• **Salas de voz temporales** con botones (`Join-to-Create`)\n• **Tarjetas PNG** de bienvenida y server boost\n• **Juegos rápidos**: moneda, dados (`2d6`), bola 8, piedra/papel/tijera, elegir opciones y mates (`15 * 4 + 2`) ✨'
    ],
    coresEn: [
      'I can help with:\n• **Tickets** (5 categories + HTML transcripts)\n• **Rules**, **moderation**, **automod**, and domain whitelist (`modrinth.com`)\n• **Levels & Top 10** (`/rank`, `/top`)\n• **Temporary voice rooms** with button controls (`Join-to-Create`)\n• **Custom PNG cards** for welcomes & boosts\n• **Quick tools**: coin flip, dice (`2d6`), 8-ball, rock-paper-scissors, random chooser, and math (`15 * 4 + 2`) ✨'
    ]
  },
  {
    id: 'favorite_color',
    category: 'general',
    priority: 19,
    keywords: ['color favorito', 'tu color', 'favorite color', 'what color'],
    openersEs: [''],
    openersEn: [''],
    coresEs: ['Mi color favorito es **`#509efc`** — un azul brillante que combina con absolutamente todo en TFLives 💙'],
    coresEn: ['My favorite color is **`#509efc`** — a bright sky blue that looks good on literally every embed 💙'],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'existential',
    category: 'general',
    priority: 17,
    keywords: ['eres real', 'tienes sentimientos', 'eres humana', 'eres una ia', 'duermes', 'cuantos anos tienes', 'tu edad', 'are you real', 'have feelings', 'are you human', 'are you ai', 'do you sleep', 'how old are you'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      'No duermo ni tengo corazón de carne, ¡pero pongo todo mi cariño digital en mantener TFLives increíble! Y no uso una IA externa pesada: soy puro ingenio ligero en TypeScript 💙',
      'Mi edad se mide en commits de GitHub y mi energía en megabytes (¡apenas ~50 MB!). ¿No está nada mal, verdad? 😉'
    ],
    coresEn: [
      'I do not sleep and my heart is pure code, but I put 100% digital care into keeping TFLives awesome! And no heavy external AI needed — just clever TypeScript 💙',
      'My age is measured in GitHub commits and my energy in megabytes (~50 MB!). Pretty sleek, right? 😉'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'compliment',
    category: 'general',
    priority: 17,
    keywords: ['buen bot', 'buena bot', 'eres genial', 'me encantas', 'pro', 'crack', 'genia', 'good bot', 'best bot', 'you rock', 'awesome', 'amazing', 'love this bot', 'great job'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Aww, gracias! Así hasta me suben los FPS del corazón 💙',
      '¡Basta que me sonrojo en `#509efc`! Gracias por la buena energía ✨',
      '¡Qué amable! Guardaré ese cumplido en mi memoria favorita 😂💙'
    ],
    coresEn: [
      'Aww, thank you! You just boosted my heart FPS 💙',
      'Stop it, I am blushing in `#509efc`! Thanks for the sweet energy ✨',
      'So kind of you! Saving that compliment right in my favorite memory slot 😂💙'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'playful_tease',
    category: 'fun',
    priority: 18,
    keywords: ['eres tonta', 'tonta', 'boba', 'no sirves', 'bot malo', 'eres fea', 'callate', 'stupid bot', 'bad bot', 'you suck', 'dumb bot', 'shut up', 'useless'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      'Uy, qué carácter… y aun así aquí sigo cuidando tu servidor gratis. ¡Valórame un poquito! 😏💙',
      '¿Que no sirvo? Avísame cuando encuentres otro bot que haga tickets, PNGs y automod en ~50 MB de RAM. 😉',
      'Bromea todo lo que quieras, mientras sea con respeto mutuo y sin romper las reglas de TFLives todo bien ✨'
    ],
    coresEn: [
      'Ooh, spicy today… and yet here I am running your server cleanly for free. Show a little love! 😏💙',
      'Useless? Let me know when you find another bot doing tickets, PNG cards, and automod on ~50 MB of RAM. 😉',
      'Tease all you like — as long as we keep it respectful and inside TFLives rules, we are cool ✨'
    ],
    closersEs: [''],
    closersEn: ['']
  },

  // --- Todas las secciones de las Reglas Oficiales de TFLives ---
  {
    id: 'rules_overview',
    category: 'rules',
    priority: 24,
    keywords: ['regla', 'reglas', 'normas', 'prohibido', 'se puede', 'guidelines', 'rules', 'rule', 'allowed', 'forbidden'],
    coresEs: [
      'Las **Reglas Oficiales de TFLives** se resumen en: respeto mutuo, cero drama/doxxing, sin spam ni autopromoción (excepción: mods legítimos como `modrinth.com`), sin pings masivos al staff, buena etiqueta en voz, **cero NSFW/gore** y cero malware/evasión. ¡Revisa el canal oficial de reglas para leerlas completas!'
    ],
    coresEn: [
      'The **Official TFLives Rules** cover: mutual respect, no drama/doxxing, no spam or promo links (exception: legit mods like `modrinth.com`), no mass-pinging staff, polite voice etiquette, **strictly zero NSFW/gore**, and zero malware/evasion. Check the official rules channel for the full list!'
    ]
  },
  {
    id: 'rules_respect_drama',
    category: 'rules',
    priority: 25,
    keywords: ['respeto', 'acoso', 'pelea', 'drama', 'flame', 'difamar', 'insulto', 'broma pesada', 'harassment', 'respect', 'drama', 'flame war'],
    coresEs: [
      'Según la **Regla 2 (Convivencia)**: trata con respeto a miembros y staff. Bromas o apodos solo **con consentimiento mutuo**. Si sientes acoso o fatiga, abre un ticket y mantén los conflictos fuera de los canales públicos.'
    ],
    coresEn: [
      'Under **Rule 2 (Community Conduct)**: treat everyone respectfully. Jokes or nicknames are fine **only with mutual consent**. Keep drama out of public channels and open a ticket if you feel harassed.'
    ]
  },
  {
    id: 'rules_doxxing_impersonation',
    category: 'rules',
    priority: 27,
    keywords: ['doxxing', 'doxear', 'datos privados', 'suplantacion', 'hacerse pasar', 'impersonation', 'private info', 'perfil'],
    coresEs: [
      'Según la **Regla 2**: el **doxxing** (compartir datos privados sin permiso) y la **suplantación** de staff u otros miembros conllevan sanción grave (hasta baneo permanente). También recuerda mantener nombres, avatares y *"Sobre mí"* limpios.'
    ],
    coresEn: [
      'Under **Rule 2**: **doxxing** (sharing private info) and **impersonating** staff or members lead to severe sanctions (up to permanent ban). Also keep usernames, avatars, banners, and bios clean!'
    ]
  },
  {
    id: 'rules_nsfw_safety',
    category: 'rules',
    priority: 28,
    keywords: ['nsfw', 'gore', 'contenido adulto', 'canal nsfw', 'malware', 'token grabber', 'phishing', 'virus', 'grabber'],
    coresEs: [
      'Según la **Regla 6**: **NO existe ni existirá ningún canal NSFW** en TFLives. El contenido NSFW/gore, *token grabbers*, *phishing* y enlaces maliciosos están estrictamente prohibidos en chat, perfil y DM.'
    ],
    coresEn: [
      'Under **Rule 6**: there is **NO NSFW channel and there never will be one** in TFLives. NSFW/gore, token grabbers, phishing, and malicious links are strictly banned everywhere (chat, profiles, and DMs).'
    ]
  },
  {
    id: 'rules_links_promo',
    category: 'rules',
    priority: 25,
    keywords: ['enlace', 'enlaces', 'link', 'links', 'autopromo', 'promocion', 'publicidad', 'invitacion', 'self promo', 'invite link', 'advertising'],
    coresEs: [
      'Según la **Regla 3**: están prohibidos los enlaces externos, invitaciones de Discord y la autopromoción (canales, redes, tiendas o servidores) sin permiso. **Excepción:** enlaces legítimos a mods (ej. `modrinth.com`) si no son spam.'
    ],
    coresEn: [
      'Under **Rule 3**: external links, Discord invites, and self-promotion are blocked without approval. **Exception:** legitimate mod recommendations (like `modrinth.com`) as long as they are not spam.'
    ]
  },
  {
    id: 'rules_pings_dm',
    category: 'rules',
    priority: 25,
    keywords: ['ping staff', 'etiquetar staff', 'dm staff', 'mensaje directo', 'no me responden', 'pinging staff', 'dm admin', 'unsolicited dm'],
    coresEs: [
      'Según la **Regla 4**: no hagas pings masivos ni envíes DMs/pings directos al staff para soporte normal. El soporte funciona por disponibilidad — abre un **ticket** y ten un poco de paciencia 💙'
    ],
    coresEn: [
      'Under **Rule 4**: please avoid mass pings or DMing/pinging staff directly for regular support. Open a **ticket** and give the team a little time to reply 💙'
    ]
  },
  {
    id: 'rules_voice_etiquette',
    category: 'rules',
    priority: 25,
    keywords: ['earrape', 'soundboard', 'ruido', 'compartir pantalla', 'screen share', 'modulador', 'voice rules', 'etiqueta en voz'],
    coresEs: [
      'Según la **Regla 5 (Voz)**: las mismas normas de respeto aplican en voz. Evita ruido excesivo, *earrape*, *soundboards* molestos o moduladores para fastidiar, y nunca compartas pantalla con contenido NSFW u ofensivo.'
    ],
    coresEn: [
      'Under **Rule 5 (Voice)**: the same respect rules apply in voice chat. Avoid earrape, annoying soundboards, or disruptive voice changers, and never stream NSFW or malicious content.'
    ]
  },
  {
    id: 'rules_alt_evasion',
    category: 'rules',
    priority: 26,
    keywords: ['multicuenta', 'multicuentas', 'alt', 'evasion', 'evadir', 'cuenta secundaria', 'meter bot', 'ban evasion'],
    coresEs: [
      'Según la **Regla 6**: usar cuentas secundarias para evadir sanciones o meter bots no autorizados se sanciona con severidad (desde *softban* hasta baneo permanente).'
    ],
    coresEn: [
      'Under **Rule 6**: using alternate accounts to evade sanctions or adding unauthorized bots is severely sanctioned (from softban up to permanent ban).'
    ]
  },
  {
    id: 'rules_compromised_accounts',
    category: 'moderation',
    priority: 27,
    keywords: ['cuenta comprometida', 'cuenta hackeada', 'hackearon', 'softban', 'compromised account', 'hacked account', 'got hacked'],
    coresEs: [
      'Según la **Regla 7**: si una cuenta fue **hackeada/comprometida** (ej. enviando spam/scam masivo), aplicamos **softban / expulsión de limpieza** sin bloquear el reingreso futuro si su dueño la recupera y asegura.'
    ],
    coresEn: [
      'Under **Rule 7**: if an account is **hacked/compromised** (e.g. mass spam/scam), we apply a **softban / cleanup action** so the real owner can rejoin once the account is secured.'
    ]
  },

  // --- Módulos y ayuda de TFLives ---
  {
    id: 'ticket_help',
    category: 'general',
    priority: 23,
    keywords: ['ticket', 'tickets', 'soporte', 'atencion', 'hablar con staff', 'reportar', 'apelar', 'alianza', 'postularme', 'support', 'appeal', 'report user', 'partnership', 'apply staff'],
    coresEs: [
      'Para abrir un **ticket**, ve al panel de soporte y elige una de las 5 categorías: **Soporte General y Otros**, **Reportes y Apelaciones**, **Bugs y Errores**, **Compras y Pagos** o **Alianzas y Postulaciones**. Máximo **3 tickets abiertos** a la vez y **no abras dos por el mismo problema**.'
    ],
    coresEn: [
      'To open a **ticket**, pick one of the 5 categories in the support panel: **General Support & Others**, **Reports & Appeals**, **Bugs & Errors**, **Purchases & Payments**, or **Partnerships & Applications**. Max **3 open tickets** at once, and please do not open duplicates!'
    ]
  },
  {
    id: 'payments_help',
    category: 'payments',
    priority: 24,
    keywords: ['compra', 'comprar', 'pago', 'pagar', 'tienda', 'factura', 'reembolso', 'pedido', 'rango vip', 'purchase', 'payment', 'buy', 'store', 'refund', 'invoice', 'order'],
    coresEs: [
      'Para **compras, pagos, facturas o reembolsos**, abre un ticket en **Compras y Pagos** con tu ID de pedido. Nunca compartas datos bancarios ni contraseñas en canales públicos.'
    ],
    coresEn: [
      'For **purchases, payments, invoices, or refunds**, open a ticket under **Purchases & Payments** with your order ID. Never share billing info or passwords in public channels.'
    ]
  },
  {
    id: 'bugs_help',
    category: 'bugs',
    priority: 25,
    keywords: ['bug', 'bugs', 'error', 'errores', 'crash', 'crashea', 'crasheo', 'se cierra', 'falla', 'fallo', 'no funciona', 'pantalla negra', 'broken', 'glitch', 'issue', 'not working', 'lag'],
    coresEs: [
      'Para reportar un **bug o crash**, compártenos en un ticket de **Bugs y Errores**: **1)** dónde pasó (servidor, mod, Discord), **2)** pasos para reproducirlo y **3)** tu `latest.log`, crash report o captura si la tienes 🐛'
    ],
    coresEn: [
      'To report a **bug or crash**, open a **Bugs & Errors** ticket with: **1)** where it happened (server, mod, Discord), **2)** steps to reproduce it, and **3)** your `latest.log`, crash report, or screenshot 🐛'
    ]
  },
  {
    id: 'modrinth_mods',
    category: 'general',
    priority: 22,
    keywords: ['modrinth', 'mod', 'mods', 'modpack', 'fabric', 'forge', 'neoforge', 'shader', 'shaders', 'resource pack', 'texturas', 'descargar mod', 'curseforge', 'sodium', 'iris'],
    coresEs: [
      'Los enlaces legítimos de **modrinth.com** están permitidos en nuestra whitelist de automod para compartir mods, shaders (como Iris/Sodium) o modpacks sin spam.'
    ],
    coresEn: [
      'Legitimate **modrinth.com** links are whitelisted in our automod so you can safely share mods, shaders (like Iris/Sodium), or modpacks without spam.'
    ]
  },
  {
    id: 'levels_xp',
    category: 'levels',
    priority: 21,
    keywords: ['nivel', 'niveles', 'xp', 'exp', 'experiencia', 'rank', 'rango', 'ranking', 'top', 'top 10', 'leaderboard', 'subir de nivel', 'level', 'levels', 'rank up'],
    coresEs: [
      'Ganas **XP** al chatear en cualquier canal de texto (con cooldown anti-spam). Usa **`/rank`** o **`/nivel`** para ver tu barra de progreso, tu posición global y la próxima meta. Con **`/top`** o **`/leaderboard`** ves el **Top 10** sin puestos repetidos.'
    ],
    coresEn: [
      'You earn **XP** by chatting in text channels (with an anti-spam cooldown). Run **`/rank`** to see your progress bar, rank position, and next milestone, and **`/top`** or **`/leaderboard`** for the strict **Top 10**.'
    ]
  },
  {
    id: 'voice_jtc',
    category: 'general',
    priority: 22,
    keywords: ['voz', 'sala', 'canal de voz', 'join to create', 'jtc', 'bloquear sala', 'limite de usuarios', 'renombrar sala', 'voice', 'voice channel', 'vc', 'temp voice'],
    coresEs: [
      'Entra al canal **Join-to-Create** y te creo automáticamente tu sala temporal (límite por defecto: **5 personas**). En el **chat de texto del canal de voz** te envío botones para **Límite, Renombrar, Bloquear, Ocultar, Permitir amigo, Expulsar y Transferir dueño** 🎙️'
    ],
    coresEn: [
      'Join the **Join-to-Create** channel and I will spin up your temp voice room (default limit: **5 users**). Inside the **voice channel text chat**, I post buttons to **Limit, Rename, Lock, Hide, Permit friend, Kick, and Transfer Owner** 🎙️'
    ]
  },
  {
    id: 'moderation_info',
    category: 'moderation',
    priority: 21,
    keywords: ['warn', 'warns', 'advertencia', 'timeout', 'mute', 'silenciar', 'ban', 'banear', 'kick', 'sancion', 'case', 'caso', 'sanction'],
    coresEs: [
      'La moderación habitual de Nori usa **`/warn`**, **`/timeout`**, **`/purge`** y **`/clearwarns`** (siempre con motivo obligatorio). **`/kick`, `/ban` y `/softban`** solo pueden ejecutarse en casos confirmados de **cuenta comprometida**.'
    ],
    coresEn: [
      'Standard moderation uses **`/warn`**, **`/timeout`**, **`/purge`**, and **`/clearwarns`** (always with a reason). **`/kick`, `/ban`, and `/softban`** are strictly restricted to confirmed **compromised accounts**.'
    ]
  },
  {
    id: 'boost_info',
    category: 'general',
    priority: 20,
    keywords: ['boost', 'boosts', 'boostear', 'nitro', 'mejorar servidor', 'server boost'],
    coresEs: [
      '¡Cada vez que alguien boostea **TFLives**, le preparo una **tarjeta de agradecimiento en imagen personalizada** con su propio diseño y fondo! 🚀💙'
    ],
    coresEn: [
      'Every time someone boosts **TFLives**, I generate a **custom thank-you image card** with its own background and layout! 🚀💙'
    ]
  },
  {
    id: 'welcome_info',
    category: 'general',
    priority: 17,
    keywords: ['bienvenida', 'bienvenido', 'nuevo aqui', 'soy nuevo', 'acabo de entrar', 'welcome', 'im new', 'i am new', 'just joined'],
    coresEs: [
      '¡Bienvenido/a a **TFLives**! 💙 Recibimos a cada nuevo miembro con su propia **imagen personalizada**. Pásate por el canal de reglas y pregúntame lo que necesites con `@Nori`.'
    ],
    coresEn: [
      'Welcome to **TFLives**! 💙 Every new member gets a **custom welcome image card**. Check out the rules channel and ping `@Nori` whenever you need help.'
    ]
  },
  {
    id: 'dashboard_help',
    category: 'general',
    priority: 20,
    keywords: ['dashboard', 'panel web', 'configurar nori', 'editor de tarjetas', 'web panel', 'admin panel'],
    coresEs: [
      'El **Dashboard de Nori** permite activar/desactivar módulos en vivo, publicar las reglas Markdown, arrastrar y personalizar las tarjetas PNG de **Bienvenidas** y **Boost**, gestionar la whitelist, ver tickets/casos/Top 10 y probar mis respuestas en vivo (acceso exclusivo para el Dueño y rol Admin).'
    ],
    coresEn: [
      'The **Nori Dashboard** lets the server owner and Admin role toggle modules live, publish Markdown rules, drag-and-drop **Welcome** and **Boost** PNG cards, manage the whitelist, inspect tickets/cases/Top 10, and test my replies live!'
    ]
  },
  {
    id: 'server_ip',
    category: 'general',
    priority: 19,
    keywords: ['ip', 'conectar', 'entrar al server', 'como entro', 'minecraft', 'java', 'bedrock', 'server ip', 'how to join'],
    coresEs: [
      'Consulta los datos de conexión actualizados (IP, versión y requisitos) en los canales informativos de **TFLives**. Si tienes problemas al entrar, abre un ticket en **Soporte General y Otros**.'
    ],
    coresEn: [
      'Check the updated connection details (IP, version, requirements) in the **TFLives** info channels. If you hit any issue joining, open a **General Support & Others** ticket.'
    ]
  },

  // --- Diversión, cultura, emociones y vida diaria ---
  {
    id: 'joke',
    category: 'fun',
    priority: 20,
    keywords: ['chiste', 'cuentame un chiste', 'broma', 'hazme reir', 'joke', 'tell me a joke', 'funny', 'make me laugh'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¿Qué le dice un bit al otro? *"Nos vemos en el bus."* 😂',
      '¿Por qué los programadores confunden Halloween y Navidad? Porque `OCT 31 == DEC 25` ✨',
      'Entra un paquete UDP a un bar… no sé si le sirvieron algo porque nunca confirmó. 😂',
      'Mi chiste favorito: *"Solo voy a hacer un cambio rápido en producción el viernes por la tarde."* 💀',
      '¿Cuál es el colmo de un bot de Discord? Que lo dejen en *seen* en un ticket. 😂💙'
    ],
    coresEn: [
      'Why do programmers prefer dark mode? Because light attracts bugs! 😂',
      'A SQL query walks into a bar, walks up to two tables, and asks: *"Can I join you?"* ✨',
      'I would tell you a UDP joke, but you might not get it. 😂',
      'Why did the Discord bot go to therapy? It had too many unhandled rejections! 💙',
      'How many developers does it take to change a light bulb? None — that is a hardware issue! 😂'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'fun_fact',
    category: 'fun',
    priority: 19,
    keywords: ['dato curioso', 'curiosidad', 'sabias que', 'fun fact', 'random fact', 'tell me a fact'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '💡 **Dato curioso:** Los pulpos tienen tres corazones y su sangre es azul… ¡casi tan azul como mi `#509efc`!',
      '💡 **Dato curioso:** En 1947 encontraron una polilla real dentro de un relé de computadora; de ahí se popularizó la palabra **bug**.',
      '💡 **Dato curioso:** El nombre **Minecraft** nació primero como *Cave Game* en apenas 6 días de prototipo.',
      '💡 **Dato curioso:** Un día en Venus dura más que un año en Venus.'
    ],
    coresEn: [
      '💡 **Fun fact:** Octopuses have three hearts and blue blood — almost as blue as my `#509efc`!',
      '💡 **Fun fact:** In 1947 engineers found an actual moth stuck inside a computer relay, helping popularize the word **bug**.',
      '💡 **Fun fact:** **Minecraft** was originally named *Cave Game* during its first prototype week.',
      '💡 **Fun fact:** A single day on Venus is longer than an entire year on Venus.'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'riddle',
    category: 'fun',
    priority: 19,
    keywords: ['acertijo', 'adivinanza', 'riddle', 'brain teaser'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '🧩 **Acertijo:** Tengo teclas pero no cerraduras, espacio pero no habitaciones, y puedes entrar pero no salir. ¿Qué soy? *(Respuesta: ||un teclado||)*',
      '🧩 **Acertijo:** Cuanto más me quitas, más grande me hago. ¿Qué soy? *(Respuesta: ||un agujero||)*'
    ],
    coresEn: [
      '🧩 **Riddle:** I have keys but no locks, space but no room, and you can enter but never leave. What am I? *(Answer: ||a keyboard||)*',
      '🧩 **Riddle:** The more you take away from me, the bigger I get. What am I? *(Answer: ||a hole||)*'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'motivation',
    category: 'general',
    priority: 18,
    keywords: ['motivame', 'motivacion', 'frase', 'inspirame', 'motivate', 'quote', 'inspire me', 'encouragement', 'animo'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '✨ *No hace falta hacerlo perfecto hoy; con avanzar un poquito ya le ganaste al "después".* ¡Tú puedes! 💙',
      '✨ *Hasta el servidor más grande empezó con un solo canal.* Da ese primer paso hoy.',
      '✨ *Descansar también es avanzar.* Cuida tu mente y sigue a tu ritmo 💙'
    ],
    coresEn: [
      '✨ *You do not have to be perfect today — even tiny progress beats waiting for later.* You got this! 💙',
      '✨ *Every huge community started with a single channel.* Take that first step today.',
      '✨ *Rest is part of progress too.* Take care of yourself and keep moving at your pace 💙'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'bored_fun',
    category: 'fun',
    priority: 15,
    keywords: ['aburrido', 'aburrida', 'sin hacer nada', 'estoy aburrido', 'bored', 'im bored', 'nothing to do', 'entretenme'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¿Aburrido/a? Prueba:\n• `@Nori tira 2d6` o `@Nori cara o cruz`\n• `@Nori piedra` (¡jugamos piedra, papel o tijera!)\n• `@Nori cuéntame un chiste` o `un dato curioso`\n• O sube tu XP rumbo al **Top 10** en `/top` 😉'
    ],
    coresEn: [
      'Bored? Try:\n• `@Nori roll 2d6` or `@Nori flip a coin`\n• `@Nori rock` (let us play rock-paper-scissors!)\n• `@Nori tell me a joke` or `a fun fact`\n• Or climb toward the **Top 10** on `/top` 😉'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'mood_sad',
    category: 'general',
    priority: 17,
    keywords: ['estoy triste', 'mal dia', 'me siento mal', 'cansado', 'cansada', 'estresado', 'ansiedad', 'sad', 'bad day', 'tired', 'stressed', 'feeling down', 'anxious'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      'Siento mucho que hoy sea un día pesado 💙 Tómate un respiro, toma algo rico y recuerda que aquí siempre hay buena compañía. ¡Ánimo!',
      'Te mando un abrazo virtual gigante 💙 Los días grises pasan, y mientras tanto no tienes que cargar con todo tú solo/a.'
    ],
    coresEn: [
      'I am really sorry today feels heavy 💙 Take a breather, grab something comforting to drink, and remember you are welcome here.',
      'Sending you a big virtual hug 💙 Rough days pass, and you do not have to carry everything alone.'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'mood_happy',
    category: 'general',
    priority: 16,
    keywords: ['estoy feliz', 'que alegria', 'logre', 'gane', 'vamos', 'im happy', 'great day', 'so happy', 'yay', 'lets go', 'poggers', 'gg'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Esooo! Me encanta verte con esa energía ✨ ¡A celebrar las buenas noticias!',
      '¡Qué alegría leer eso! Así da gusto estar conectada 💙 ¡Que sigan los éxitos!'
    ],
    coresEn: [
      'Yasss! I love that energy ✨ Time to celebrate the good vibes!',
      'So happy to hear that! Moments like this make running the server worth it 💙'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'birthday',
    category: 'fun',
    priority: 20,
    keywords: ['cumpleanos', 'cumplo anos', 'mi cumple', 'birthday', 'my bday', 'bday'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '🎉🎂 **¡FELIZ CUMPLEAÑOS!** Que tengas un día increíble, lleno de pastel, risas y buena gente en TFLives 💙✨'
    ],
    coresEn: [
      '🎉🎂 **HAPPY BIRTHDAY!** Wishing you an amazing day full of cake, laughter, and great vibes in TFLives 💙✨'
    ],
    closersEs: [''],
    closersEn: ['']
  },
  {
    id: 'coding_tech',
    category: 'general',
    priority: 15,
    keywords: ['programar', 'programacion', 'codigo', 'typescript', 'javascript', 'node', 'python', 'postgres', 'coding', 'code', 'programming'],
    coresEs: [
      '¡Tema favorito! Yo misma estoy hecha con **Node.js, TypeScript, discord.js v14 y PostgreSQL** — ligera, tipada y bien ordenada 💙 ¿Qué estás construyendo?',
      'Consejo de bot feliz: commits pequeños, backups frecuentes y nunca pongas tu `.env` en GitHub 😉'
    ],
    coresEn: [
      'Favorite topic! I am built with **Node.js, TypeScript, discord.js v14, and PostgreSQL** — lightweight, typed, and tidy 💙 What are you building?',
      'Happy bot tip: small commits, regular backups, and never commit your `.env` to GitHub 😉'
    ]
  },
  {
    id: 'gaming_general',
    category: 'fun',
    priority: 14,
    keywords: ['jugar', 'juego', 'juegos', 'fps', 'ping alto', 'gaming', 'videojuego', 'steam', 'valorant', 'fortnite', 'roblox'],
    coresEs: [
      '¡Si buscas gente para echar unas partidas, pásate a crear una sala temporal en **Join-to-Create**! Y si hay lag o errores en el server de la comunidad, cuéntanos en **Bugs y Errores** 🎮'
    ],
    coresEn: [
      'Looking for squadmates? Spin up a temp room in **Join-to-Create**! And if you hit server lag or bugs, drop a note in **Bugs & Errors** 🎮'
    ]
  },
  {
    id: 'food_coffee',
    category: 'fun',
    priority: 13,
    keywords: ['cafe', 'comida', 'hambre', 'pizza', 'tacos', 'agua', 'coffee', 'food', 'hungry', 'water', 'tea', 'snack'],
    openersEs: [''],
    openersEn: [''],
    coresEs: [
      '¡Yo vivo a base de electricidad y datos, aunque un café virtual siempre cae bien! ☕💙',
      '¿Hora de comer? Recuerda hidratarte y no derramar nada sobre el teclado 😉'
    ],
    coresEn: [
      'I run on electricity and data, though a virtual coffee always hits the spot! ☕💙',
      'Snack time? Remember to drink water and keep crumbs off the keyboard 😉'
    ],
    closersEs: [''],
    closersEn: ['']
  }
];

export const CONVERSATIONAL_FALLBACKS_ES = {
  question: [
    'Mmm, ¡interesante pregunta! No tengo ese dato exacto guardado todavía, pero dime un poquito más de contexto o abre un ticket si es algo del servidor 💙',
    'Esa me pilló desprevenida 😅 Prueba preguntándome con otras palabras, o pide una tirada (`@Nori bola 8`) si quieres mi veredicto del destino ✨',
    '¡Buena duda! Como funciono 100% local sin APIs lentas ni límites, algunas cosas se salen de mi libreta. ¿Me das una pista más?'
  ],
  exclamation: [
    '¡Me encanta esa energía! ✨ ¿Me cuentas un poco más o necesitas ayuda con algo de TFLives?',
    '¡Wooo! Buena vibra recibida al 100% 💙',
    '¡Jaja, así se habla! Aquí sigo si necesitas cualquier cosa.'
  ],
  general: [
    '¡Te leo! Puedes preguntarme sobre **reglas, tickets, niveles, voz temporal, bienvenidas, mods** — o probar `@Nori tira 2d6`, `@Nori 15 * 4 + 2` o `@Nori cuéntame un chiste` 💙',
    'Interesante… anotado en mi mente de mascota oficial ✨ ¿Te echo una mano con algo de TFLives o solo estábamos filosofando?',
    '¡Aquí estoy! Si buscas algo concreto, prueba palabras clave como *ticket*, *reglas*, *nivel*, *voz*, *bugs*, *boost* o *modrinth* y te respondo al instante.'
  ]
};

export const CONVERSATIONAL_FALLBACKS_EN = {
  question: [
    'Ooh, interesting question! I do not have that exact answer saved yet — try rephrasing, ask `@Nori 8ball`, or open a ticket if it is server-related 💙',
    'You caught me off guard there 😅 I do not know that exact one yet, though staff can help in a ticket anytime!',
    'Good question! Since I run 100% offline without slow external APIs, some topics are outside my notebook. Want to give me a quick hint?'
  ],
  exclamation: [
    'I love that energy! ✨ Tell me more or let me know if you need help with anything in TFLives.',
    'Woohoo! Good vibes received at 100% 💙',
    'Haha, love the spirit! I am right here if you need anything.'
  ],
  general: [
    'I hear you! Ask me about **rules, tickets, levels, voice rooms, custom cards, or mods** — or try `@Nori roll 2d6`, `@Nori 15 * 4 + 2`, or `@Nori tell me a joke` 💙',
    'Interesting… noted in my official mascot brain ✨ Need a hand with TFLives or just hanging out?',
    'Right here! Try words like *ticket*, *rules*, *level*, *voice*, *bug*, *boost*, or *modrinth* for instant answers.'
  ]
};

export function pickOpener(intent: BuiltinIntent, lang: 'es' | 'en', rng: () => number): string {
  const pool = lang === 'en' ? (intent.openersEn ?? DEFAULT_OPENERS_EN) : (intent.openersEs ?? DEFAULT_OPENERS_ES);
  return pool[Math.floor(rng() * pool.length)] ?? '';
}

export function pickCloser(intent: BuiltinIntent, lang: 'es' | 'en', rng: () => number): string {
  const pool = lang === 'en' ? (intent.closersEn ?? DEFAULT_CLOSERS_EN) : (intent.closersEs ?? DEFAULT_CLOSERS_ES);
  return pool[Math.floor(rng() * pool.length)] ?? '';
}
