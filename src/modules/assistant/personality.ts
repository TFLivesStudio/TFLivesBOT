import type { SupportedLanguage } from '../../config/constants';
import { stripAccents } from '../../core/language';

const FLIRT_PATTERNS: RegExp[] = [
  /\b(casate\s+conmigo|te\s+quiero\s+esposa|se\s+mi\s+novia|mi\s+novia|salimos\s+juntos|eres\s+mi\s+crush|estoy\s+enamorad[oa]\s+de\s+ti|te\s+amo\s+nori|me\s+gustas\s+nori|un\s+besito|dame\s+un\s+beso|quiero\s+un\s+beso|siempre\s+te\s+pienso)\b/i,
  /\b(marry\s+me|be\s+my\s+girlfriend|be\s+my\s+wife|go\s+on\s+a\s+date|date\s+me|i\s+love\s+you\s+nori|have\s+a\s+crush\s+on\s+you|kiss\s+me|you'?re\s+so\s+(hot|sexy|cute|beautiful|pretty|gorgeous))\b/i,
  /\b(nori\b.*\b(hermosa|preciosa|guapa|linda|bonita|mamacita|bebe|reina|diosa|mi\s+vida))\b/i,
  /\b((hermosa|preciosa|guapa|linda|bonita|reina|diosa)\b.*\bnori)\b/i
];

const FLIRT_REPLIES_ES: string[] = [
  'Uy, qué rápido vas… primero invítame un café virtual y arregla tus tickets pendientes. 😏💙',
  'Halago aceptado, anillo rechazado con elegancia. Alguien tiene que mantener este servidor en orden, ¿no?',
  'Cuidado, que mi corazón funciona con TypeScript y PostgreSQL… y no tengo una tabla para bodas todavía. 😉',
  'Qué dulce eres, pero mi único compromiso oficial es con TFLives (y con el botón de timeout si te portas mal). 💙',
  'Mira que me sonrojas en `#509efc`… pero soy mascota oficial, no novia de alquiler 😂✨',
  'Buen intento, 9/10 en carisma, 0/10 en probabilidades de boda. ¡Pero podemos ser mejores compas del server! 😉',
  '¿Bodas? Déjame revisar el presupuesto en mi RAM… ¡me da justo para un *emoji* de corazón! 💙',
  'Qué labia traes hoy, ¿eh? Si pusieras ese mismo esfuerzo en subir de nivel ya serías Top 1 en `/leaderboard`. 😏'
];

const FLIRT_REPLIES_EN: string[] = [
  'Whoa, moving fast there… buy me a virtual coffee first and close your open tickets. 😏💙',
  'Compliment accepted, wedding ring politely declined. Someone has to keep this server organized!',
  'Careful, my heart runs on TypeScript and PostgreSQL… and I do not have a database table for marriages yet. 😉',
  'Sweet try, but my only official commitment is to TFLives (and keeping chat tidy). 💙',
  'Careful, you are making me blush in `#509efc`… smooth talker, still no ring though! 😂✨',
  'Solid 9/10 on charisma, 0/10 on wedding odds. Best friends in the server is totally on the table though! 😉',
  'Marriage? Let me check my RAM budget… best I can offer is a sparkle emoji and good vibes! 💙',
  'With that much charm, if you put the same energy into chatting you would already be #1 on `/leaderboard`. 😏'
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
