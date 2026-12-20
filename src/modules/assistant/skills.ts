import type { SupportedLanguage } from '../../config/constants';
import { stripAccents } from '../../core/language';

export interface GuildStatsSnapshot {
  guildName?: string;
  memberCount?: number;
  boostCount?: number;
  boostTier?: number;
}

export interface SkillResult {
  skillId: string;
  reply: string;
}

const EIGHT_BALL_ES = [
  '🎱 Definitivamente **sí**.',
  '🎱 Todo apunta a que **sí** 💙',
  '🎱 Sin duda alguna, ¡adelante!',
  '🎱 Mmm… pregúntame de nuevo en un ratito.',
  '🎱 Ahora mismo no lo tengo claro, mejor respira y vuelve a intentar.',
  '🎱 Mi instinto de mascota dice que **no** por ahora.',
  '🎱 Mejor no contar con ello esta vez 😅',
  '🎱 Muy dudoso… aunque los milagros existen ✨'
];

const EIGHT_BALL_EN = [
  '🎱 Definitely **yes**.',
  '🎱 All signs point to **yes** 💙',
  '🎱 Without a doubt, go for it!',
  '🎱 Hmm… ask me again in a little bit.',
  '🎱 Blurry right now — take a breath and try again.',
  '🎱 My mascot instinct says **no** for now.',
  '🎱 Better not count on it this time 😅',
  '🎱 Very doubtful… though surprises happen ✨'
];

/**
 * Evaluador aritmético seguro (sin `eval`): soporta +, -, *, /, %, ^ y paréntesis.
 */
export function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, '').replace(/x/gi, '*').replace(/,/g, '.');
  if (!/^[0-9+\-*/%^().]+$/.test(cleaned) || !/[+\-*/%^]/.test(cleaned)) {
    return null;
  }
  if (cleaned.length > 80) return null;

  let pos = 0;

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < cleaned.length && (cleaned[pos] === '+' || cleaned[pos] === '-')) {
      const op = cleaned[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parsePower();
    if (left === null) return null;
    while (
      pos < cleaned.length &&
      (cleaned[pos] === '*' || cleaned[pos] === '/' || cleaned[pos] === '%')
    ) {
      const op = cleaned[pos++];
      const right = parsePower();
      if (right === null) return null;
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) return null;
        left /= right;
      } else {
        if (right === 0) return null;
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number | null {
    const base = parsePrimary();
    if (base === null) return null;
    if (pos < cleaned.length && cleaned[pos] === '^') {
      pos++;
      const exp = parsePower();
      if (exp === null || Math.abs(exp) > 100) return null;
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePrimary(): number | null {
    if (pos >= cleaned.length) return null;
    if (cleaned[pos] === '+') {
      pos++;
      return parsePrimary();
    }
    if (cleaned[pos] === '-') {
      pos++;
      const val = parsePrimary();
      return val === null ? null : -val;
    }
    if (cleaned[pos] === '(') {
      pos++;
      const inner = parseExpression();
      if (inner === null || cleaned[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const start = pos;
    let hasDot = false;
    while (pos < cleaned.length && (/[0-9]/.test(cleaned[pos]) || cleaned[pos] === '.')) {
      if (cleaned[pos] === '.') {
        if (hasDot) return null;
        hasDot = true;
      }
      pos++;
    }
    if (pos === start) return null;
    const num = Number(cleaned.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  }

  const result = parseExpression();
  if (result === null || pos !== cleaned.length || !Number.isFinite(result)) {
    return null;
  }
  return Math.round(result * 1e6) / 1e6;
}

function tryMathSkill(text: string, lang: SupportedLanguage): SkillResult | null {
  const match = text.match(/(?:cuanto\s+es|calcula|resuelve|what\s+is|calc|math)?\s*([0-9(][0-9\s+\-*/%^().,x]{1,60}[0-9)])\s*\??$/i);
  if (!match) return null;
  const candidate = match[1].trim();
  // Evitar falsos positivos como fechas tipo 2026-12-19
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(candidate)) return null;
  const value = safeEvaluateMath(candidate);
  if (value === null) return null;
  return {
    skillId: 'math',
    reply:
      lang === 'en'
        ? `🧮 \`${candidate}\` = **${value}**! Easy peasy.`
        : `🧮 \`${candidate}\` = **${value}**. ¡Fácil y al instante!`
  };
}

function tryTimeSkill(normalized: string, lang: SupportedLanguage): SkillResult | null {
  if (/\b(que\s+hora\s+es|hora\s+actual|que\s+dia\s+es|fecha\s+de\s+hoy|what\s+time|current\s+time|what\s+day\s+is|today'?s?\s+date)\b/i.test(normalized)) {
    const now = new Date();
    const time = now.toISOString().slice(11, 16);
    const date = now.toISOString().slice(0, 10);
    return {
      skillId: 'time_date',
      reply:
        lang === 'en'
          ? `⏰ Right now in server time it is **${time} UTC** (${date}). Time flies in TFLives!`
          : `⏰ Ahora mismo en el reloj del servidor son las **${time} UTC** (${date}). ¡El tiempo vuela en TFLives!`
    };
  }
  return null;
}

function tryServerStatsSkill(
  normalized: string,
  lang: SupportedLanguage,
  stats?: GuildStatsSnapshot
): SkillResult | null {
  if (!stats || stats.memberCount === undefined) return null;
  if (/\b(cuantos\s+(somos|miembros|usuarios|boosts)|total\s+de\s+(miembros|boosts)|how\s+many\s+(members|users|boosts)|member\s+count|boost\s+count)\b/i.test(normalized)) {
    const name = stats.guildName || 'TFLives';
    const boosts = stats.boostCount ?? 0;
    const tier = stats.boostTier ?? 0;
    return {
      skillId: 'server_stats',
      reply:
        lang === 'en'
          ? `📊 **${name}** currently has **${stats.memberCount.toLocaleString('en-US')} members** and **${boosts} boosts** (Level **${tier}**). Awesome community! 💙`
          : `📊 Ahora mismo **${name}** cuenta con **${stats.memberCount.toLocaleString('es-ES')} miembros** y **${boosts} boosts** (Nivel **${tier}**). ¡Gran comunidad! 💙`
    };
  }
  return null;
}

function tryCoinFlipSkill(normalized: string, lang: SupportedLanguage, rng: () => number): SkillResult | null {
  if (/\b(cara\s+o\s+cruz|tira\s+una\s+moneda|lanzar\s+moneda|flip\s+a\s+coin|coin\s+flip|heads\s+or\s+tails)\b/i.test(normalized)) {
    const heads = rng() < 0.5;
    return {
      skillId: 'coin_flip',
      reply:
        lang === 'en'
          ? `🪙 I flipped a coin and got… **${heads ? 'Heads' : 'Tails'}**!`
          : `🪙 ¡Lancé una moneda y salió **${heads ? 'Cara' : 'Cruz'}**!`
    };
  }
  return null;
}

function tryDiceSkill(normalized: string, lang: SupportedLanguage, rng: () => number): SkillResult | null {
  const match = normalized.match(/\b(?:tira\s+(?:un\s+)?dado|lanzar\s+dado|roll(?:\s+a)?\s+dice|roll\s+)?(\d{0,2})d(\d{1,4})\b/i);
  const simpleDice = /\b(tira\s+un\s+dado|lanzar\s+dado|roll\s+a?\s*dice|roll\s+die)\b/i.test(normalized);
  if (!match && !simpleDice) return null;

  const count = match && match[1] ? Math.min(10, Math.max(1, Number.parseInt(match[1], 10))) : 1;
  const sides = match && match[2] ? Math.min(1000, Math.max(2, Number.parseInt(match[2], 10))) : 6;
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(rng() * sides) + 1);
  }
  const total = rolls.reduce((a, b) => a + b, 0);
  const detail = count > 1 ? ` (${rolls.join(' + ')} = **${total}**)` : '';
  return {
    skillId: 'dice',
    reply:
      lang === 'en'
        ? `🎲 Rolled \`${count}d${sides}\`: **${count > 1 ? total : rolls[0]}**${count > 1 ? ` (${rolls.join(', ')})` : ''}!`
        : `🎲 Tirada \`${count}d${sides}\`: salió **${count > 1 ? total : rolls[0]}**${detail}!`
  };
}

function tryChooserSkill(text: string, lang: SupportedLanguage, rng: () => number): SkillResult | null {
  const match = text.match(/(?:elige\s+entre|escoje\s+entre|escoge\s+entre|choose\s+between|pick\s+between)\s+(.+)/i);
  if (!match) return null;
  const rawList = match[1].replace(/[?.!]+$/, '').trim();
  const options = rawList
    .split(/\s*(?:,|\bo\b|\bu\b|\bor\b|\|)\s*/i)
    .map((o) => o.trim())
    .filter(Boolean);
  if (options.length < 2) return null;
  const picked = options[Math.floor(rng() * options.length)];
  return {
    skillId: 'chooser',
    reply:
      lang === 'en'
        ? `✨ Out of those options, I pick: **${picked}**!`
        : `✨ De esas opciones, yo elijo: **${picked}** 💙`
  };
}

function tryEightBallSkill(normalized: string, lang: SupportedLanguage, rng: () => number): SkillResult | null {
  if (/\b(8ball|bola\s*8|bola\s+magica|magic\s+8\s*ball|si\s+o\s+no|yes\s+or\s+no)\b/i.test(normalized)) {
    const pool = lang === 'en' ? EIGHT_BALL_EN : EIGHT_BALL_ES;
    return {
      skillId: 'eight_ball',
      reply: pool[Math.floor(rng() * pool.length)]
    };
  }
  return null;
}

function tryRpsSkill(normalized: string, lang: SupportedLanguage, rng: () => number): SkillResult | null {
  const match = normalized.match(/\b(piedra|papel|tijera|tijeras|rock|paper|scissors)\b/i);
  if (!match) return null;
  // Solo activar si el mensaje es corto o explícitamente pide jugar
  if (normalized.split(/\s+/).length > 8 && !/\b(juguemos|jugar|play|rps|ppt)\b/i.test(normalized)) {
    return null;
  }

  const raw = match[1].toLowerCase();
  const player =
    raw.startsWith('piedra') || raw === 'rock'
      ? 0
      : raw.startsWith('papel') || raw === 'paper'
        ? 1
        : 2;
  const bot = Math.floor(rng() * 3);
  const namesEs = ['Piedra 🪨', 'Papel 📄', 'Tijera ✂️'];
  const namesEn = ['Rock 🪨', 'Paper 📄', 'Scissors ✂️'];
  const names = lang === 'en' ? namesEn : namesEs;

  let outcomeEs = '¡Empate! Qué sincronía.';
  let outcomeEn = 'Tie! Great minds think alike.';
  if ((player + 1) % 3 === bot) {
    outcomeEs = '¡Te gané esta vez! Revancha cuando quieras 😉';
    outcomeEn = 'I win this round! Rematch anytime 😉';
  } else if ((bot + 1) % 3 === player) {
    outcomeEs = '¡Me ganaste! Bien jugado ✨';
    outcomeEn = 'You beat me! Well played ✨';
  }

  return {
    skillId: 'rps',
    reply:
      lang === 'en'
        ? `You: **${names[player]}** vs Nori: **${names[bot]}** — ${outcomeEn}`
        : `Tú: **${names[player]}** vs Nori: **${names[bot]}** — ${outcomeEs}`
  };
}

export function runOfflineSkills(
  rawText: string,
  lang: SupportedLanguage,
  rng: () => number,
  guildStats?: GuildStatsSnapshot
): SkillResult | null {
  const normalized = stripAccents(rawText);
  return (
    tryTimeSkill(normalized, lang) ??
    tryServerStatsSkill(normalized, lang, guildStats) ??
    tryCoinFlipSkill(normalized, lang, rng) ??
    tryDiceSkill(normalized, lang, rng) ??
    tryChooserSkill(rawText, lang, rng) ??
    tryEightBallSkill(normalized, lang, rng) ??
    tryRpsSkill(normalized, lang, rng) ??
    tryMathSkill(rawText, lang)
  );
}
