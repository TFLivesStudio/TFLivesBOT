export const BOT_NAME = 'Nori';
export const BOT_VERSION = '1.0.0';

export const NORI_COLOR = 0x509efc;
export const NORI_COLOR_HEX = '#509efc';

export const MAX_OPEN_TICKETS_PER_USER = 3;

export type SupportedLanguage = 'es' | 'en';

export type ModuleKey =
  | 'moderation'
  | 'automod'
  | 'tickets'
  | 'logs'
  | 'levels'
  | 'boost'
  | 'joinToCreate'
  | 'assistant'
  | 'autoroles'
  | 'tempRoles'
  | 'music'
  | 'streamAlerts'
  | 'gameServerStatus'
  | 'minigames';

export const DEFAULT_MODULE_STATES: Record<ModuleKey, boolean> = {
  moderation: true,
  automod: true,
  tickets: true,
  logs: true,
  levels: true,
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
