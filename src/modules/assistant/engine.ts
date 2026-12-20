import type { SupportedLanguage } from '../../config/constants';
import { detectLanguage, stripAccents } from '../../core/language';
import type { IAProvider } from './aiProvider';
import {
  BUILTIN_INTENTS,
  CONVERSATIONAL_FALLBACKS_EN,
  CONVERSATIONAL_FALLBACKS_ES,
  pickCloser,
  pickOpener
} from './knowledgeBase';
import { getFlirtReply, isFlirting } from './personality';
import { checkSevereSafety, getSafetyRefusal } from './safety';
import { runOfflineSkills, type GuildStatsSnapshot } from './skills';

export interface ScriptedResponse {
  id?: number;
  category: string;
  triggerKeywords: string[];
  channelId?: string | null;
  responseEs: string;
  responseEn: string;
  priority: number;
  enabled: boolean;
}

export interface ChannelContextInfo {
  channelId: string;
  label: string;
  description: string;
  customRules: string;
  allowAutoReply: boolean;
}

export interface GenerateNoriReplyInput {
  text: string;
  channelId: string;
  defaultLang?: SupportedLanguage;
  categoryHint?: string;
  responses: ScriptedResponse[];
  channelContext?: ChannelContextInfo | null;
  guildStats?: GuildStatsSnapshot;
  aiProvider?: IAProvider;
  flirtSeed?: number;
  rng?: () => number;
}

export interface NoriReplyResult {
  reply: string;
  lang: SupportedLanguage;
  source: 'safety' | 'flirt' | 'scripted' | 'skill' | 'builtin' | 'ai' | 'fallback';
  matched: boolean;
  shouldLogToGeneralLogs: boolean;
  matchedResponseId?: number;
  matchedIntentId?: string;
  skillId?: string;
}

// Memoria anti-repetición ligera por canal (máx. 200 canales para cuidar RAM)
const lastReplyByChannel = new Map<string, string>();

function rememberReply(channelId: string, reply: string): void {
  if (lastReplyByChannel.size >= 200 && !lastReplyByChannel.has(channelId)) {
    const oldest = lastReplyByChannel.keys().next().value;
    if (oldest) lastReplyByChannel.delete(oldest);
  }
  lastReplyByChannel.set(channelId, reply);
}

function pickNonRepeating(
  pool: string[],
  channelId: string,
  rng: () => number
): string {
  if (pool.length === 0) return '';
  if (pool.length === 1) return pool[0];
  const last = lastReplyByChannel.get(channelId);
  const filtered = pool.filter((item) => item !== last);
  const source = filtered.length > 0 ? filtered : pool;
  return source[Math.floor(rng() * source.length)];
}

/**
 * Distancia de Levenshtein acotada (solo devuelve <= 1) para tolerar erratas comunes
 * como "tiket" -> "ticket", "reqlas" -> "reglas", "modrint" -> "modrinth".
 */
function isEditDistanceOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a === b) return true;
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++; j++;
      continue;
    }
    edits++;
    if (edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

function scoreKeywords(normalizedText: string, tokens: string[], keywords: string[]): number {
  let score = 0;
  const singleKeywords: string[] = [];

  for (const rawKw of keywords) {
    const kw = stripAccents(rawKw.trim());
    if (!kw) continue;
    if (kw.includes(' ')) {
      if (normalizedText.includes(kw)) score += 24;
    } else {
      singleKeywords.push(kw);
    }
  }

  // Evita que un solo token del usuario (ej. "hola") sume puntos por varios sinónimos ("hola" + "holis" + "holaa")
  const uniqueTokens = new Set(tokens);
  for (const token of uniqueTokens) {
    let bestForToken = 0;
    for (const kw of singleKeywords) {
      if (token === kw) {
        bestForToken = Math.max(bestForToken, 14);
        break;
      }
      if (kw.length >= 5 && token.includes(kw)) {
        bestForToken = Math.max(bestForToken, 7);
      } else if (kw.length >= 5 && token.length >= 4 && isEditDistanceOne(token, kw)) {
        bestForToken = Math.max(bestForToken, 8);
      }
    }
    score += bestForToken;
  }

  return score;
}

function scoreResponseMatch(
  normalizedText: string,
  tokens: string[],
  response: ScriptedResponse,
  channelId: string,
  categoryHint?: string
): number {
  if (!response.enabled) return 0;
  if (response.channelId && response.channelId !== channelId) return 0;

  const kwScore = scoreKeywords(normalizedText, tokens, response.triggerKeywords);
  if (kwScore === 0) return 0;

  let score = kwScore + response.priority;
  if (response.channelId === channelId) score += 15;
  if (categoryHint && response.category === categoryHint) score += 12;
  return score;
}

function hasGreetingPrefix(tokens: string[]): boolean {
  return tokens.some((t) =>
    ['hola', 'holi', 'holis', 'wenas', 'buenas', 'hello', 'hey', 'hi', 'hiya'].includes(t)
  );
}

function appendChannelRules(
  reply: string,
  lang: SupportedLanguage,
  channelContext?: ChannelContextInfo | null
): string {
  if (!channelContext?.customRules?.trim()) return reply;
  const rulePrefix = lang === 'en' ? 'Channel note' : 'Nota de este canal';
  return `${reply}\n\n📌 *${rulePrefix}:* ${channelContext.customRules.trim()}`;
}

export async function generateNoriReply(input: GenerateNoriReplyInput): Promise<NoriReplyResult> {
  const defaultLang = input.defaultLang ?? 'es';
  const lang = detectLanguage(input.text, defaultLang);
  const rng = input.rng ?? Math.random;

  // 1. Seguridad estricta PRIMERO (cero bromas, cero sarcasmo, se registra en logs)
  const safety = checkSevereSafety(input.text);
  if (safety.blocked) {
    return {
      reply: getSafetyRefusal(safety, lang),
      lang,
      source: 'safety',
      matched: true,
      shouldLogToGeneralLogs: safety.shouldLogToGeneralLogs
    };
  }

  // 2. Coqueteo o bromas ligeras hacia Nori
  if (isFlirting(input.text)) {
    const reply = getFlirtReply(lang, input.flirtSeed);
    rememberReply(input.channelId, reply);
    return {
      reply,
      lang,
      source: 'flirt',
      matched: true,
      shouldLogToGeneralLogs: false
    };
  }

  const normalized = stripAccents(input.text);
  const tokens = normalized.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const greetingUsed = hasGreetingPrefix(tokens);

  // 3. Respuestas personalizadas del administrador en PostgreSQL (máxima prioridad)
  let bestCustom: ScriptedResponse | null = null;
  let bestCustomScore = 0;

  for (const candidate of input.responses) {
    const score = scoreResponseMatch(normalized, tokens, candidate, input.channelId, input.categoryHint);
    if (score > bestCustomScore) {
      bestCustomScore = score;
      bestCustom = candidate;
    }
  }

  if (bestCustom) {
    const core = lang === 'en' ? bestCustom.responseEn : bestCustom.responseEs;
    const reply = appendChannelRules(core, lang, input.channelContext);
    rememberReply(input.channelId, reply);
    return {
      reply,
      lang,
      source: 'scripted',
      matched: true,
      shouldLogToGeneralLogs: false,
      matchedResponseId: bestCustom.id
    };
  }

  // 4. Habilidades dinámicas sin API (hora live, stats live, mates seguras, dados, moneda, bola 8, RPS, selector)
  const skill = runOfflineSkills(input.text, lang, rng, input.guildStats);
  if (skill) {
    const prefix = greetingUsed ? (lang === 'en' ? 'Hey! ' : '¡Hola! ') : '';
    const reply = `${prefix}${skill.reply}`;
    rememberReply(input.channelId, reply);
    return {
      reply,
      lang,
      source: 'skill',
      matched: true,
      shouldLogToGeneralLogs: false,
      skillId: skill.skillId
    };
  }

  // 5. Motor combinatorio integrado (intents ES/EN con tolerancia a erratas y multi-intent)
  let bestIntent = null as (typeof BUILTIN_INTENTS)[number] | null;
  let bestIntentScore = 0;

  for (const intent of BUILTIN_INTENTS) {
    let score = scoreKeywords(normalized, tokens, intent.keywords);
    if (intent.patterns?.some((p) => p.test(normalized))) {
      score += 20;
    }
    if (score === 0) continue;
    score += intent.priority;
    if (input.categoryHint && intent.category === input.categoryHint) {
      score += 10;
    }
    if (score > bestIntentScore) {
      bestIntentScore = score;
      bestIntent = intent;
    }
  }

  if (bestIntent) {
    const cores = lang === 'en' ? bestIntent.coresEn : bestIntent.coresEs;
    const core = pickNonRepeating(cores, input.channelId, rng);
    const shouldPrependGreeting =
      greetingUsed && !['greeting', 'good_morning', 'good_afternoon', 'good_night'].includes(bestIntent.id);
    const opener = shouldPrependGreeting
      ? (lang === 'en' ? 'Hey! ' : '¡Hola! ')
      : pickOpener(bestIntent, lang, rng);
    const closer = pickCloser(bestIntent, lang, rng);
    const combined = `${opener}${core}${closer}`.trim();
    const reply = appendChannelRules(combined, lang, input.channelContext);
    rememberReply(input.channelId, reply);
    return {
      reply,
      lang,
      source: 'builtin',
      matched: true,
      shouldLogToGeneralLogs: false,
      matchedIntentId: bestIntent.id
    };
  }

  // 6. Proveedor de IA opcional (desactivado por defecto)
  if (input.aiProvider?.enabled) {
    const aiText = await input.aiProvider.generate({
      message: input.text,
      lang,
      channelContext: input.channelContext
    });
    if (aiText) {
      rememberReply(input.channelId, aiText);
      return {
        reply: aiText,
        lang,
        source: 'ai',
        matched: true,
        shouldLogToGeneralLogs: false
      };
    }
  }

  // 7. Fallback conversacional consciente del contexto del canal y tipo de mensaje
  const ctx = input.channelContext;
  if (ctx && (ctx.description.trim() || ctx.customRules.trim())) {
    const parts: string[] = [];
    if (lang === 'en') {
      parts.push(
        `I do not have an exact script for that in **${ctx.label || 'this channel'}**, so here is a quick reminder about this space:`
      );
      if (ctx.description.trim()) parts.push(ctx.description.trim());
      if (ctx.customRules.trim()) parts.push(`📌 **Rules:** ${ctx.customRules.trim()}`);
      parts.push('Need deeper help? Feel free to open a support ticket! 💙');
    } else {
      parts.push(
        `No tengo un guion exacto para eso en **${ctx.label || 'este canal'}**, pero te recuerdo el contexto de este espacio:`
      );
      if (ctx.description.trim()) parts.push(ctx.description.trim());
      if (ctx.customRules.trim()) parts.push(`📌 **Reglas:** ${ctx.customRules.trim()}`);
      parts.push('Si necesitas ayuda más específica, ¡abre un ticket de soporte! 💙');
    }
    const reply = parts.join('\n');
    rememberReply(input.channelId, reply);
    return {
      reply,
      lang,
      source: 'fallback',
      matched: false,
      shouldLogToGeneralLogs: false
    };
  }

  const fallbackSet = lang === 'en' ? CONVERSATIONAL_FALLBACKS_EN : CONVERSATIONAL_FALLBACKS_ES;
  const trimmed = input.text.trim();
  const bucket = /[?¿]/.test(trimmed)
    ? fallbackSet.question
    : /[!¡]/.test(trimmed)
      ? fallbackSet.exclamation
      : fallbackSet.general;

  const reply = pickNonRepeating(bucket, input.channelId, rng);
  rememberReply(input.channelId, reply);

  return {
    reply,
    lang,
    source: 'fallback',
    matched: false,
    shouldLogToGeneralLogs: false
  };
}
