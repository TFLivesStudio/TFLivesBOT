import type { SupportedLanguage } from '../config/constants';

const UNIT_MS: Record<string, number> = {
  s: 1000,
  sec: 1000,
  secs: 1000,
  segundo: 1000,
  segundos: 1000,
  m: 60 * 1000,
  min: 60 * 1000,
  mins: 60 * 1000,
  minuto: 60 * 1000,
  minutos: 60 * 1000,
  h: 60 * 60 * 1000,
  hr: 60 * 60 * 1000,
  hrs: 60 * 60 * 1000,
  hora: 60 * 60 * 1000,
  horas: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  dia: 24 * 60 * 60 * 1000,
  dias: 24 * 60 * 60 * 1000,
  día: 24 * 60 * 60 * 1000,
  días: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
  sem: 7 * 24 * 60 * 60 * 1000,
  semana: 7 * 24 * 60 * 60 * 1000,
  semanas: 7 * 24 * 60 * 60 * 1000
};

export function parseDurationMs(input: string): number | null {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return null;

  const regex = /(\d+)\s*([a-záéíóú]+)/gi;
  let total = 0;
  let matched = false;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    const amount = Number.parseInt(match[1], 10);
    const unit = UNIT_MS[match[2]];
    if (!Number.isFinite(amount) || amount <= 0 || !unit) {
      return null;
    }
    total += amount * unit;
    matched = true;
  }

  return matched && total > 0 ? total : null;
}

export function formatDuration(ms: number, lang: SupportedLanguage = 'es'): string {
  const seconds = Math.max(1, Math.floor(ms / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}${lang === 'es' ? 'd' : 'd'}`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (secs > 0 && parts.length === 0) parts.push(`${secs}s`);
  return parts.join(' ');
}
