import type { SupportedLanguage } from '../../config/constants';
import { stripAccents } from '../../core/language';

const FLIRT_PATTERNS: RegExp[] = [
  /\b(casate\s+conmigo|te\s+quiero\s+esposa|se\s+mi\s+novia|mi\s+novia|salimos\s+juntos|eres\s+mi\s+crush|estoy\s+enamorad[oa]\s+de\s+ti|te\s+amo\s+nori)\b/i,
  /\b(marry\s+me|be\s+my\s+girlfriend|be\s+my\s+wife|go\s+on\s+a\s+date|date\s+me|i\s+love\s+you\s+nori|you'?re\s+so\s+(hot|sexy|cute|beautiful|pretty))\b/i,
  /\b(nori\b.*\b(hermosa|preciosa|guapa|linda|bonita|mamacita|bebe))\b/i,
  /\b((hermosa|preciosa|guapa|linda|bonita)\b.*\bnori)\b/i
];

const FLIRT_REPLIES_ES: string[] = [
  'Uy, qué rápido vas… primero invítame un café virtual y arregla tus tickets pendientes. 😏💙',
  'Halago aceptado, anillo rechazado con elegancia. Alguien tiene que mantener este servidor en orden, ¿no?',
  'Cuidado, que mi corazón funciona con TypeScript y PostgreSQL… y no tengo una tabla para bodas todavía. 😉',
  'Qué dulce eres, pero mi único compromiso oficial es con TFLives (y con el botón de timeout si te portas mal). 💙'
];

const FLIRT_REPLIES_EN: string[] = [
  'Whoa, moving fast there… buy me a virtual coffee first and close your open tickets. 😏💙',
  'Compliment accepted, wedding ring politely declined. Someone has to keep this server organized!',
  'Careful, my heart runs on TypeScript and PostgreSQL… and I do not have a database table for marriages yet. 😉',
  'Sweet try, but my only official commitment is to TFLives (and keeping chat tidy). 💙'
];

export function isFlirting(text: string): boolean {
  const normalized = stripAccents(text);
  return FLIRT_PATTERNS.some((regex) => regex.test(normalized));
}

export function getFlirtReply(lang: SupportedLanguage, seed?: number): string {
  const pool = lang === 'en' ? FLIRT_REPLIES_EN : FLIRT_REPLIES_ES;
  const idx = seed !== undefined ? Math.abs(seed) % pool.length : Math.floor(Math.random() * pool.length);
  return pool[idx];
}
