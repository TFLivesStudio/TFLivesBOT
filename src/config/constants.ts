export const BOT_NAME = 'Nori';
export const BOT_VERSION = '2.0.0';

export const NORI_COLOR = 0x509efc;
export const NORI_COLOR_HEX = '#509efc';

export const MAX_OPEN_TICKETS_PER_USER = 3;
export const DEFAULT_JTC_USER_LIMIT = 5;

export type SupportedLanguage = 'es' | 'en';

export type ModuleKey =
  | 'moderation'
  | 'automod'
  | 'tickets'
  | 'logs'
  | 'levels'
  | 'rules'
  | 'welcome'
  | 'boost'
  | 'joinToCreate'
  | 'assistant'
  | 'autoroles'
  | 'tempRoles'
  | 'music'
  | 'streamAlerts'
  | 'gameServerStatus'
  | 'minigames';

/**
 * Módulos que SIEMPRE permanecen activos (no se pueden desactivar desde el Dashboard).
 */
export const ALWAYS_ACTIVE_MODULES: ReadonlySet<ModuleKey> = new Set(['rules', 'welcome']);

export const DEFAULT_MODULE_STATES: Record<ModuleKey, boolean> = {
  moderation: true,
  automod: true,
  tickets: true,
  logs: true,
  levels: true,
  rules: true,
  welcome: true,
  boost: true,
  joinToCreate: true,
  assistant: true,
  autoroles: false,
  tempRoles: false,
  music: false,
  streamAlerts: false,
  gameServerStatus: false,
  minigames: false
};

export const DEFAULT_WHITELIST_DOMAINS: string[] = ['modrinth.com'];

export const DEFAULT_RULES_TITLE = 'REGLAS OFICIALES DEL SERVIDOR — TFLIVES';

export const DEFAULT_RULES_MARKDOWN = `## 1. Disposiciones generales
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
  - **Excepción de mods:** Se permiten enlaces/menciones a **mods** (ej. \`modrinth.com\`) cuando sean recomendaciones legítimas y no spam/publicidad encubierta.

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
- **Cuentas comprometidas (sin excepciones):** Si una cuenta fue hackeada/comprometida (ej. spam masivo de enlaces/estafas), se aplica **softban / baneo de expulsión** para limpiar sin bloquear el reingreso futuro si el dueño recupera la cuenta.`;

export type TicketCategoryKey =
  | 'general'
  | 'reports'
  | 'bugs'
  | 'payments'
  | 'partnerships';

export interface TicketCategoryMeta {
  key: TicketCategoryKey;
  labelEs: string;
  labelEn: string;
  descriptionEs: string;
  descriptionEn: string;
  emoji: string;
  alwaysPingStaff: boolean;
}

export const TICKET_CATEGORIES: TicketCategoryMeta[] = [
  {
    key: 'general',
    labelEs: 'Soporte General y Otros',
    labelEn: 'General Support & Others',
    descriptionEs: 'Dudas generales, ayuda técnica o consultas varias.',
    descriptionEn: 'General questions, technical help, or other inquiries.',
    emoji: '💬',
    alwaysPingStaff: false
  },
  {
    key: 'reports',
    labelEs: 'Reportes y Apelaciones',
    labelEn: 'Reports & Appeals',
    descriptionEs: 'Reporta usuarios o apela una sanción del servidor.',
    descriptionEn: 'Report users or appeal a server sanction.',
    emoji: '🛡️',
    alwaysPingStaff: true
  },
  {
    key: 'bugs',
    labelEs: 'Bugs y Errores',
    labelEn: 'Bugs & Errors',
    descriptionEs: 'Informa de fallos en servidores, mods o Discord.',
    descriptionEn: 'Report issues with servers, mods, or Discord.',
    emoji: '🐛',
    alwaysPingStaff: false
  },
  {
    key: 'payments',
    labelEs: 'Compras y Pagos',
    labelEn: 'Purchases & Payments',
    descriptionEs: 'Soporte con pedidos, rangos, facturas o reembolsos.',
    descriptionEn: 'Help with orders, ranks, invoices, or refunds.',
    emoji: '💳',
    alwaysPingStaff: true
  },
  {
    key: 'partnerships',
    labelEs: 'Alianzas y Postulaciones',
    labelEn: 'Partnerships & Applications',
    descriptionEs: 'Propuestas de alianza, creadores o postulaciones al staff.',
    descriptionEn: 'Partnership proposals, creators, or staff applications.',
    emoji: '🤝',
    alwaysPingStaff: true
  }
];
