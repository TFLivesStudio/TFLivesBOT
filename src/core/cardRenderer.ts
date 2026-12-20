import type { SKRSContext2D } from '@napi-rs/canvas';
import { NORI_COLOR_HEX } from '../config/constants';

export type BackgroundPreset =
  | 'tflives-blue'
  | 'midnight'
  | 'aurora'
  | 'cyber-navy'
  | 'obsidian';

export type CardTextAlign = 'left' | 'center' | 'right';

export interface CardFontOption {
  id: string;
  label: string;
  stack: string;
}

export interface CardTextElement {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  align: CardTextAlign;
  bold: boolean;
}

export interface CardAvatarElement {
  x: number;
  y: number;
  size: number;
  borderColor: string;
  borderWidth: number;
}

export interface ImageCardConfig {
  width: number;
  height: number;
  backgroundPreset: BackgroundPreset;
  backgroundUrl: string;
  overlayOpacity: number;
  borderColor: string;
  fontFamily: string;
  avatar: CardAvatarElement;
  title: CardTextElement;
  username: CardTextElement;
  subtitle: CardTextElement;
}

export type CardLayoutPresetKey = 'classic-left' | 'centered' | 'compact-right';

export interface CardLayoutPreset {
  label: string;
  avatar: Pick<CardAvatarElement, 'x' | 'y' | 'size'>;
  title: Pick<CardTextElement, 'x' | 'y' | 'align'>;
  username: Pick<CardTextElement, 'x' | 'y' | 'align'>;
  subtitle: Pick<CardTextElement, 'x' | 'y' | 'align'>;
}

/**
 * 6 familias tipográficas multiplataforma que lucen claramente distintas tanto en
 * Linux/Bot-Hosting (Liberation / DejaVu / Bitstream Charter / FreeSans) como en Windows.
 */
export const CARD_FONT_OPTIONS: CardFontOption[] = [
  {
    id: 'moderna',
    label: 'Moderna Sans',
    stack: "'Liberation Sans', 'DejaVu Sans', 'Segoe UI', Arial, sans-serif"
  },
  {
    id: 'elegante',
    label: 'Elegante Serif',
    stack: "'Liberation Serif', 'DejaVu Serif', Georgia, serif"
  },
  {
    id: 'tech',
    label: 'Tech Mono',
    stack: "'Liberation Mono', 'DejaVu Sans Mono', Consolas, 'Courier New', monospace"
  },
  {
    id: 'editorial',
    label: 'Editorial Clásica',
    stack: "'Bitstream Charter', 'FreeSerif', Georgia, serif"
  },
  {
    id: 'geometrica',
    label: 'Geométrica Suave',
    stack: "'FreeSans', 'DejaVu Sans', 'Trebuchet MS', Verdana, sans-serif"
  },
  {
    id: 'display',
    label: 'Display Impacto',
    stack: "Impact, 'DejaVu Sans', 'Liberation Sans', sans-serif"
  }
];

export const CARD_LAYOUT_PRESETS: Record<CardLayoutPresetKey, CardLayoutPreset> = {
  'classic-left': {
    label: 'Clásico Izquierda',
    avatar: { x: 155, y: 170, size: 168 },
    title: { x: 280, y: 120, align: 'left' },
    username: { x: 280, y: 178, align: 'left' },
    subtitle: { x: 280, y: 230, align: 'left' }
  },
  centered: {
    label: 'Centrado Elegante',
    avatar: { x: 450, y: 102, size: 132 },
    title: { x: 450, y: 210, align: 'center' },
    username: { x: 450, y: 256, align: 'center' },
    subtitle: { x: 450, y: 298, align: 'center' }
  },
  'compact-right': {
    label: 'Banner Derecha',
    avatar: { x: 745, y: 170, size: 168 },
    title: { x: 620, y: 120, align: 'right' },
    username: { x: 620, y: 178, align: 'right' },
    subtitle: { x: 620, y: 230, align: 'right' }
  }
};

export function resolveFontStack(fontIdOrName: string | undefined): string {
  if (!fontIdOrName || !fontIdOrName.trim()) return CARD_FONT_OPTIONS[0].stack;
  const trimmed = fontIdOrName.trim();
  const byId = CARD_FONT_OPTIONS.find(
    (f) => f.id.toLowerCase() === trimmed.toLowerCase() || f.label.toLowerCase() === trimmed.toLowerCase()
  );
  if (byId) return byId.stack;
  if (trimmed.includes(',')) return trimmed;
  return `'${trimmed.replace(/['"]/g, '')}', 'Liberation Sans', 'DejaVu Sans', sans-serif`;
}

export const CARD_PRESETS: Record<
  BackgroundPreset,
  { label: string; stops: [string, string, string] }
> = {
  'tflives-blue': {
    label: 'TFLives Azul (#509efc)',
    stops: ['#0d1b2a', '#1b3a5f', '#509efc']
  },
  midnight: {
    label: 'Medianoche Discord',
    stops: ['#111214', '#1e1f22', '#2b2d31']
  },
  aurora: {
    label: 'Aurora Boreal',
    stops: ['#0b192c', '#1e4e79', '#00b4d8']
  },
  'cyber-navy': {
    label: 'Cyber Navy',
    stops: ['#0f172a', '#1e3a8a', '#3b82f6']
  },
  obsidian: {
    label: 'Obsidiana & Nori',
    stops: ['#09090b', '#18181b', '#2563eb']
  }
};

export const DEFAULT_WELCOME_CARD_CONFIG: ImageCardConfig = {
  width: 900,
  height: 340,
  backgroundPreset: 'tflives-blue',
  backgroundUrl: '',
  overlayOpacity: 0.35,
  borderColor: NORI_COLOR_HEX,
  fontFamily: 'moderna',
  avatar: {
    x: 155,
    y: 170,
    size: 168,
    borderColor: NORI_COLOR_HEX,
    borderWidth: 6
  },
  title: {
    text: '¡BIENVENIDO/A A {server}!',
    x: 280,
    y: 120,
    fontSize: 34,
    color: '#509efc',
    align: 'left',
    bold: true
  },
  username: {
    text: '{displayName}',
    x: 280,
    y: 178,
    fontSize: 44,
    color: '#ffffff',
    align: 'left',
    bold: true
  },
  subtitle: {
    text: 'Eres el miembro #{memberCount} • ¡Pásala genial! 💙',
    x: 280,
    y: 230,
    fontSize: 22,
    color: '#dbdee1',
    align: 'left',
    bold: false
  }
};

export const DEFAULT_BOOST_CARD_CONFIG: ImageCardConfig = {
  width: 900,
  height: 340,
  backgroundPreset: 'cyber-navy',
  backgroundUrl: '',
  overlayOpacity: 0.38,
  borderColor: '#f47fff',
  fontFamily: 'moderna',
  avatar: {
    x: 155,
    y: 170,
    size: 168,
    borderColor: '#f47fff',
    borderWidth: 6
  },
  title: {
    text: '¡GRACIAS POR EL SERVER BOOST! 🚀',
    x: 280,
    y: 120,
    fontSize: 30,
    color: '#f47fff',
    align: 'left',
    bold: true
  },
  username: {
    text: '{displayName}',
    x: 280,
    y: 178,
    fontSize: 44,
    color: '#ffffff',
    align: 'left',
    bold: true
  },
  subtitle: {
    text: '{server} ahora tiene {boostCount} boosts (Nivel {boostTier}) 💙',
    x: 280,
    y: 230,
    fontSize: 21,
    color: '#dbdee1',
    align: 'left',
    bold: false
  }
};

export interface CardTemplateVars {
  user?: string;
  username: string;
  displayName?: string;
  server: string;
  memberCount?: number;
  boostCount?: number;
  boostTier?: number;
  avatarUrl?: string | null;
}

export function interpolateCardText(template: string, vars: CardTemplateVars): string {
  return template
    .replace(/\{user\}/g, vars.user ?? vars.displayName ?? vars.username)
    .replace(/\{username\}/g, vars.username)
    .replace(/\{displayName\}/g, vars.displayName ?? vars.username)
    .replace(/\{server\}/g, vars.server)
    .replace(/\{memberCount\}/g, String(vars.memberCount ?? 0))
    .replace(/\{boostCount\}/g, String(vars.boostCount ?? 0))
    .replace(/\{boostTier\}/g, String(vars.boostTier ?? 0));
}

export function mergeCardConfig(
  defaults: ImageCardConfig,
  override?: Partial<ImageCardConfig> | null
): ImageCardConfig {
  if (!override) return { ...defaults };
  return {
    width: Math.max(400, Math.min(1400, Number(override.width ?? defaults.width))),
    height: Math.max(200, Math.min(700, Number(override.height ?? defaults.height))),
    backgroundPreset:
      override.backgroundPreset && override.backgroundPreset in CARD_PRESETS
        ? override.backgroundPreset
        : defaults.backgroundPreset,
    backgroundUrl:
      typeof override.backgroundUrl === 'string' ? override.backgroundUrl.trim() : defaults.backgroundUrl,
    overlayOpacity:
      typeof override.overlayOpacity === 'number'
        ? Math.max(0, Math.min(0.85, override.overlayOpacity))
        : defaults.overlayOpacity,
    borderColor:
      typeof override.borderColor === 'string' && /^#[0-9a-f]{6}$/i.test(override.borderColor)
        ? override.borderColor
        : defaults.borderColor,
    fontFamily:
      typeof override.fontFamily === 'string' && override.fontFamily.trim()
        ? override.fontFamily.trim()
        : defaults.fontFamily,
    avatar: { ...defaults.avatar, ...(override.avatar ?? {}) },
    title: { ...defaults.title, ...(override.title ?? {}) },
    username: { ...defaults.username, ...(override.username ?? {}) },
    subtitle: { ...defaults.subtitle, ...(override.subtitle ?? {}) }
  };
}

// Carga diferida para mantener el consumo de RAM en reposo cerca de ~50-60 MB
function loadCanvasModule(): typeof import('@napi-rs/canvas') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@napi-rs/canvas') as typeof import('@napi-rs/canvas');
}

function drawRoundedRect(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPresetBackground(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  preset: BackgroundPreset
): void {
  const p = CARD_PRESETS[preset] ?? CARD_PRESETS['tflives-blue'];
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, p.stops[0]);
  grad.addColorStop(0.55, p.stops[1]);
  grad.addColorStop(1, p.stops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(width * 0.88, height * 0.16, height * 0.48, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width * 0.1, height * 0.92, height * 0.36, 0, Math.PI * 2);
  ctx.fill();
  // Destello diagonal sutil
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.beginPath();
  ctx.moveTo(width * 0.35, 0);
  ctx.lineTo(width * 0.62, 0);
  ctx.lineTo(width * 0.42, height);
  ctx.lineTo(width * 0.15, height);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

async function safeLoadRemoteImage(
  loadImageFn: typeof import('@napi-rs/canvas').loadImage,
  src: string
) {
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/')) {
    const base64Data = trimmed.split(',')[1];
    if (!base64Data) return null;
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length > 650_000) return null;
    return loadImageFn(buffer);
  }
  if (/^https?:\/\//i.test(trimmed)) {
    const res = await fetch(trimmed, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength > 3_500_000) return null;
    return loadImageFn(Buffer.from(arr));
  }
  return null;
}

function drawTextLayer(
  ctx: SKRSContext2D,
  el: CardTextElement,
  fontStack: string,
  text: string,
  maxWidth: number
): void {
  const safeText = text.trim();
  if (!safeText) return;
  const weight = el.bold ? '700' : '400';
  ctx.save();
  ctx.font = `${weight} ${Math.max(10, Math.min(96, el.fontSize))}px ${fontStack}`;
  ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(el.color) ? el.color : '#ffffff';
  ctx.textAlign = el.align;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2;
  ctx.fillText(safeText, el.x, el.y, maxWidth);
  ctx.restore();
}

export async function renderCustomCardPng(
  rawConfig: ImageCardConfig,
  vars: CardTemplateVars
): Promise<Buffer> {
  const { createCanvas, loadImage } = loadCanvasModule();
  const cfg = rawConfig;
  const fontStack = resolveFontStack(cfg.fontFamily);
  const canvas = createCanvas(cfg.width, cfg.height);
  const ctx = canvas.getContext('2d');

  drawRoundedRect(ctx, 0, 0, cfg.width, cfg.height, 22);
  ctx.clip();

  let bgDrawn = false;
  if (cfg.backgroundUrl) {
    try {
      const bgImg = await safeLoadRemoteImage(loadImage, cfg.backgroundUrl);
      if (bgImg) {
        const scale = Math.max(cfg.width / bgImg.width, cfg.height / bgImg.height);
        const w = bgImg.width * scale;
        const h = bgImg.height * scale;
        ctx.drawImage(bgImg, (cfg.width - w) / 2, (cfg.height - h) / 2, w, h);
        bgDrawn = true;
      }
    } catch {
      bgDrawn = false;
    }
  }
  if (!bgDrawn) {
    drawPresetBackground(ctx, cfg.width, cfg.height, cfg.backgroundPreset);
  }

  if (cfg.overlayOpacity > 0) {
    ctx.fillStyle = `rgba(8, 12, 20, ${cfg.overlayOpacity})`;
    ctx.fillRect(0, 0, cfg.width, cfg.height);
  }

  // Borde de marca sutil
  ctx.save();
  ctx.strokeStyle = cfg.borderColor || NORI_COLOR_HEX;
  ctx.lineWidth = 6;
  drawRoundedRect(ctx, 3, 3, cfg.width - 6, cfg.height - 6, 20);
  ctx.stroke();
  ctx.restore();

  // Resplandor radial suave detrás del avatar
  const av = cfg.avatar;
  const radius = Math.max(20, Math.min(180, av.size / 2));
  ctx.save();
  const glow = ctx.createRadialGradient(av.x, av.y, radius * 0.6, av.x, av.y, radius + 36);
  glow.addColorStop(0, `${av.borderColor || NORI_COLOR_HEX}55`);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(av.x, av.y, radius + 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Avatar circular
  let avatarImg = null;
  if (vars.avatarUrl) {
    try {
      avatarImg = await safeLoadRemoteImage(loadImage, vars.avatarUrl);
    } catch {
      avatarImg = null;
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(av.x, av.y, radius + Math.max(0, av.borderWidth), 0, Math.PI * 2);
  ctx.fillStyle = av.borderColor || NORI_COLOR_HEX;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 16;
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(av.x, av.y, radius, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, av.x - radius, av.y - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#2b2d31';
    ctx.fillRect(av.x - radius, av.y - radius, radius * 2, radius * 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(radius * 0.8)}px ${fontStack}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = (vars.displayName ?? vars.username ?? 'N').slice(0, 1).toUpperCase();
    ctx.fillText(initial, av.x, av.y + 4);
  }
  ctx.restore();

  const textMaxW = Math.max(180, cfg.width - 80);
  drawTextLayer(ctx, cfg.title, fontStack, interpolateCardText(cfg.title.text, vars), textMaxW);
  drawTextLayer(
    ctx,
    cfg.username,
    fontStack,
    interpolateCardText(cfg.username.text, vars),
    textMaxW
  );
  drawTextLayer(
    ctx,
    cfg.subtitle,
    fontStack,
    interpolateCardText(cfg.subtitle.text, vars),
    textMaxW
  );

  return canvas.toBuffer('image/png');
}
