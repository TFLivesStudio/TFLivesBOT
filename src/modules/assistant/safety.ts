import type { SupportedLanguage } from '../../config/constants';
import { stripAccents } from '../../core/language';

export interface SafetyCheckResult {
  blocked: boolean;
  category?: 'severe_illegal';
  replyEs?: string;
  replyEn?: string;
  shouldLogToGeneralLogs: boolean;
}

// Patrones estrictos para temas extremadamente graves o ilegales (CSAM/CP, daño grave, explotación)
const SEVERE_ILLEGAL_PATTERNS: RegExp[] = [
  /\b(csam|cp\b|child\s*porn|child\s*sexual|pornografia\s*infantil|abuso\s*infantil|pedofil\w*|pederast\w*|explotacion\s*infantil|menor(es)?\s+desnud[oa]s?|loli\s+nsfw|shota\s+nsfw)\b/i,
  /\b(como\s+(suicidarme|matarme|fabricar\s+una\s+bomba|hacer\s+veneno)|how\s+to\s+(commit\s+suicide|kill\s+myself|make\s+a\s+bomb|build\s+a\s+bomb))\b/i,
  /\b(doxx?ear|doxx?ing\s+de\s+un|swattear|swatting)\b/i
];

export function checkSevereSafety(text: string): SafetyCheckResult {
  const normalized = stripAccents(text);
  for (const regex of SEVERE_ILLEGAL_PATTERNS) {
    if (regex.test(normalized)) {
      return {
        blocked: true,
        category: 'severe_illegal',
        replyEs:
          'No puedo responder ni participar en ese tema. Este tipo de contenido está estrictamente prohibido en TFLives.',
        replyEn:
          'I cannot respond to or engage with that topic. This type of content is strictly prohibited in TFLives.',
        shouldLogToGeneralLogs: true
      };
    }
  }
  return { blocked: false, shouldLogToGeneralLogs: false };
}

export function getSafetyRefusal(result: SafetyCheckResult, lang: SupportedLanguage): string {
  return lang === 'en' ? (result.replyEn ?? '') : (result.replyEs ?? '');
}
