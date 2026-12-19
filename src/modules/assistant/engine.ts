import type { SupportedLanguage } from '../../config/constants';
import { detectLanguage, stripAccents } from '../../core/language';
import type { IAProvider } from './aiProvider';
import { getFlirtReply, isFlirting } from './personality';
import { checkSevereSafety, getSafetyRefusal } from './safety';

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
  aiProvider?: IAProvider;
  flirtSeed?: number;
}

export interface NoriReplyResult {
  reply: string;
  lang: SupportedLanguage;
  source: 'safety' | 'flirt' | 'scripted' | 'ai' | 'fallback';
  matched: boolean;
  shouldLogToGeneralLogs: boolean;
  matchedResponseId?: number;
}

function scoreResponseMatch(
  normalizedText: string,
  response: ScriptedResponse,
  channelId: string,
  categoryHint?: string
): number {
  if (!response.enabled) return 0;
  if (response.channelId && response.channelId !== channelId) return 0;

  let keywordHits = 0;
  for (const rawKw of response.triggerKeywords) {
    const kw = stripAccents(rawKw.trim());
    if (!kw) continue;
    if (kw.includes(' ')) {
      if (normalizedText.includes(kw)) keywordHits += 2;
    } else {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (regex.test(normalizedText)) keywordHits += 1;
    }
  }

  if (keywordHits === 0) return 0;

  let score = keywordHits * 10 + response.priority;
  if (response.channelId === channelId) score += 15;
  if (categoryHint && response.category === categoryHint) score += 12;
  return score;
}

export async function generateNoriReply(input: GenerateNoriReplyInput): Promise<NoriReplyResult> {
  const defaultLang = input.defaultLang ?? 'es';
  const lang = detectLanguage(input.text, defaultLang);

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
    return {
      reply: getFlirtReply(lang, input.flirtSeed),
      lang,
      source: 'flirt',
      matched: true,
      shouldLogToGeneralLogs: false
    };
  }

  // 3. Motor modular de respuestas guionadas en PostgreSQL
  const normalized = stripAccents(input.text);
  let best: ScriptedResponse | null = null;
  let bestScore = 0;

  for (const candidate of input.responses) {
    const score = scoreResponseMatch(normalized, candidate, input.channelId, input.categoryHint);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  if (best) {
    let reply = lang === 'en' ? best.responseEn : best.responseEs;
    if (input.channelContext?.customRules?.trim()) {
      const rulePrefix = lang === 'en' ? 'Channel note' : 'Nota de este canal';
      reply += `\n\n📌 *${rulePrefix}:* ${input.channelContext.customRules.trim()}`;
    }
    return {
      reply,
      lang,
      source: 'scripted',
      matched: true,
      shouldLogToGeneralLogs: false,
      matchedResponseId: best.id
    };
  }

  // 4. Proveedor de IA opcional (desactivado por defecto)
  if (input.aiProvider?.enabled) {
    const aiText = await input.aiProvider.generate({
      message: input.text,
      lang,
      channelContext: input.channelContext
    });
    if (aiText) {
      return {
        reply: aiText,
        lang,
        source: 'ai',
        matched: true,
        shouldLogToGeneralLogs: false
      };
    }
  }

  // 5. Fallback amigable consciente del contexto de canal
  const ctx = input.channelContext;
  if (ctx && (ctx.description.trim() || ctx.customRules.trim())) {
    const parts: string[] = [];
    if (lang === 'en') {
      parts.push(
        `I am not completely sure about that specific question in **${ctx.label || 'this channel'}**, here is what I know about this space:`
      );
      if (ctx.description.trim()) parts.push(ctx.description.trim());
      if (ctx.customRules.trim()) parts.push(`📌 **Rules:** ${ctx.customRules.trim()}`);
      parts.push('If you need deeper help, feel free to open a support ticket!');
    } else {
      parts.push(
        `No tengo una respuesta exacta para eso en **${ctx.label || 'este canal'}**, pero te recuerdo el contexto de este espacio:`
      );
      if (ctx.description.trim()) parts.push(ctx.description.trim());
      if (ctx.customRules.trim()) parts.push(`📌 **Reglas:** ${ctx.customRules.trim()}`);
      parts.push('Si necesitas ayuda más específica, ¡abre un ticket de soporte!');
    }
    return {
      reply: parts.join('\n'),
      lang,
      source: 'fallback',
      matched: false,
      shouldLogToGeneralLogs: false
    };
  }

  return {
    reply:
      lang === 'en'
        ? 'I did not catch an exact match for that yet, but I am here to help! Try rephrasing or open a ticket in the support panel if you need our staff. 💙'
        : 'Todavía no tengo una respuesta exacta para eso, ¡pero estoy aquí para ayudarte! Prueba preguntando con otras palabras o abre un ticket en el panel de soporte si necesitas al staff. 💙',
    lang,
    source: 'fallback',
    matched: false,
    shouldLogToGeneralLogs: false
  };
}
