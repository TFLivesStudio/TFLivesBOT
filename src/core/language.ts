import type { SupportedLanguage } from '../config/constants';

export interface LanguageAnalysis {
  lang: SupportedLanguage;
  esScore: number;
  enScore: number;
}

// Palabras funcionales de alto peso (gramática base)
const ES_STRONG = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al',
  'que', 'en', 'por', 'para', 'con', 'sin', 'sobre', 'entre', 'desde', 'hasta',
  'como', 'pero', 'sino', 'porque', 'aunque', 'si', 'no', 'muy', 'mas', 'más',
  'ya', 'tambien', 'también', 'eso', 'esa', 'este', 'esta', 'esto', 'estos', 'estas',
  'ese', 'aquel', 'aqui', 'aquí', 'alli', 'allí', 'alla', 'allá', 'donde', 'dónde',
  'cuando', 'cuándo', 'quien', 'quién', 'cual', 'cuál', 'hay', 'soy', 'eres', 'es',
  'somos', 'son', 'estoy', 'estas', 'estás', 'está', 'estamos', 'están', 'tengo',
  'tienes', 'tiene', 'tenemos', 'tienen', 'puedo', 'puedes', 'puede', 'podemos',
  'quiero', 'quieres', 'quiere', 'voy', 'vas', 'va', 'vamos', 'hacer', 'hago',
  'hola', 'gracias', 'ayuda', 'necesito', 'favor', 'buenas', 'buenos', 'dias', 'días',
  'tardes', 'noches', 'adios', 'adiós', 'bien', 'mal', 'mi', 'mis', 'tu', 'tus',
  'su', 'sus', 'me', 'te', 'se', 'nos', 'le', 'les', 'lo', 'todo', 'todos', 'nada',
  'algo', 'alguien', 'nadie', 'uno', 'dos', 'tres', 'otra', 'otro', 'otros', 'otras',
  'casate', 'cásate', 'conmigo', 'hermosa', 'bonita', 'linda', 'guapa', 'amor',
  'servidor', 'nivel', 'reporte', 'comprar', 'pagos', 'ticket', 'soporte', 'alianza',
  'error', 'falla', 'funciona', 'problema', 'pregunta', 'respuesta', 'usuario',
  'canal', 'rol', 'roles', 'cuenta', 'banear', 'silenciar', 'advertencia', 'broma',
  'puedes', 'podrias', 'podrías', 'quisiera', 'gracias', 'claro', 'ahora', 'hoy',
  'mañana', 'ayer', 'siempre', 'nunca', 'solo', 'sólo', 'saber', 'ver', 'dar'
]);

const EN_STRONG = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'where',
  'what', 'which', 'who', 'whom', 'why', 'how', 'is', 'are', 'am', 'was', 'were',
  'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'with', 'without',
  'from', 'into', 'about', 'after', 'before', 'between', 'under', 'over', 'for',
  'to', 'of', 'in', 'on', 'at', 'by', 'this', 'that', 'these', 'those', 'it', 'its',
  'you', 'your', 'yours', 'we', 'our', 'ours', 'they', 'their', 'theirs', 'he',
  'him', 'his', 'she', 'her', 'hers', 'my', 'mine', 'me', 'us', 'them', 'not',
  'dont', "don't", 'cant', "can't", 'wont', "won't", 'isnt', "isn't", 'arent',
  "aren't", 'im', "i'm", 'ive', "i've", 'youre', "you're", 'whats', "what's",
  'thats', "that's", 'hello', 'hey', 'hi', 'thanks', 'thank', 'please', 'help',
  'need', 'want', 'know', 'like', 'love', 'good', 'great', 'bad', 'best', 'very',
  'much', 'more', 'some', 'any', 'all', 'here', 'there', 'now', 'today', 'tomorrow',
  'yesterday', 'always', 'never', 'only', 'just', 'because', 'while', 'still',
  'marry', 'beautiful', 'cute', 'pretty', 'girlfriend', 'sweetheart', 'server',
  'level', 'rank', 'report', 'appeal', 'buy', 'purchase', 'payment', 'payments',
  'support', 'issue', 'working', 'broken', 'question', 'answer', 'user', 'channel',
  'role', 'account', 'warn', 'timeout', 'mute', 'sorry', 'sure', 'yes', 'no', 'okay',
  'could', 'please', 'anyone', 'someone', 'something', 'nothing', 'everything'
]);

// Palabras compartidas o ambiguas (no suman puntos)
const AMBIGUOUS = new Set([
  'no', 'a', 'ok', 'okay', 'ban', 'kick', 'mod', 'mods', 'admin', 'staff', 'discord',
  'nori', 'bot', 'server', 'bug', 'bugs', 'ticket', 'tickets', 'xp', 'rank', 'top',
  'boost', 'link', 'links', 'spam', 'scam', 'minecraft', 'modrinth', 'tflives', 'id',
  'ping', 'lag', 'vip', 'pro', 'error', 'logs', 'log', 'dm', 'lol', 'xd', 'gg'
]);

function stripNoise(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/<a?:\w+:\d+>/g, ' ')
    .replace(/<@!?\d+>/g, ' ')
    .replace(/<#\d+>/g, ' ')
    .replace(/<@&\d+>/g, ' ')
    .trim();
}

export function analyzeLanguage(
  rawText: string,
  defaultLang: SupportedLanguage = 'es'
): LanguageAnalysis {
  const cleaned = stripNoise(rawText);
  if (!cleaned) {
    return { lang: defaultLang, esScore: 0, enScore: 0 };
  }

  let esScore = 0;
  let enScore = 0;

  // Signos y tildes propias del español
  const esChars = cleaned.match(/[áéíóúüñ¿¡ÁÉÍÓÚÜÑ]/g);
  if (esChars) {
    esScore += esChars.length * 2.5;
  }

  // Contracciones típicas del inglés
  const enContractions = cleaned.match(/\b(?:i'm|don't|can't|won't|isn't|aren't|it's|that's|what's|you're|we're|they're|i've|you've|didn't|doesn't|wouldn't|couldn't|shouldn't|i'll|you'll)\b/gi);
  if (enContractions) {
    enScore += enContractions.length * 2.5;
  }

  const tokens = cleaned
    .toLowerCase()
    .replace(/[^a-záéíóúüñ'\s]/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const token of tokens) {
    if (AMBIGUOUS.has(token)) continue;
    const isEs = ES_STRONG.has(token);
    const isEn = EN_STRONG.has(token);
    if (isEs && !isEn) {
      esScore += 1.5;
    } else if (isEn && !isEs) {
      enScore += 1.5;
    } else if (token.length >= 4) {
      // Heurísticas morfológicas ligeras para palabras fuera del diccionario
      if (/(ción|sión|mente|ando|iendo|idad|amos|emos|imos|aron|ieron)$/.test(token)) {
        esScore += 1.0;
      } else if (/(tion|sion|ment|ness|able|ible|ing|ous|ful|less|ght)$/.test(token)) {
        enScore += 1.0;
      }
    }
  }

  if (esScore === enScore) {
    return { lang: defaultLang, esScore, enScore };
  }

  return {
    lang: esScore > enScore ? 'es' : 'en',
    esScore,
    enScore
  };
}

export function detectLanguage(
  rawText: string,
  defaultLang: SupportedLanguage = 'es'
): SupportedLanguage {
  return analyzeLanguage(rawText, defaultLang).lang;
}

export function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
