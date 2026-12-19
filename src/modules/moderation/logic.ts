export type ModerationAction =
  | 'warn'
  | 'timeout'
  | 'purge'
  | 'kick'
  | 'ban'
  | 'softban'
  | 'automod';

export const SEVERE_ACTIONS: ReadonlySet<ModerationAction> = new Set(['kick', 'ban', 'softban']);

export interface EscalationRule {
  warns: number;
  timeoutMs: number;
}

export const DEFAULT_ESCALATION_RULES: EscalationRule[] = [
  { warns: 3, timeoutMs: 60 * 60 * 1000 }, // 3 warns = 1h timeout
  { warns: 5, timeoutMs: 24 * 60 * 60 * 1000 } // 5 warns = 24h timeout
];

export interface SanctionValidationInput {
  compromisedAccount?: boolean;
  reason?: string;
}

export interface SanctionValidationResult {
  allowed: boolean;
  errorEs: string;
  errorEn: string;
}

/**
 * Regla estricta de Nori:
 * `kick`, `ban` y `softban` SOLO se permiten si se trata de una cuenta comprometida
 * (ej. hackeada enviando phishing/scam masivo) y siempre con motivo obligatorio.
 */
export function validateSevereSanction(
  action: ModerationAction,
  input: SanctionValidationInput
): SanctionValidationResult {
  const reason = input.reason?.trim() ?? '';
  if (!reason) {
    return {
      allowed: false,
      errorEs: 'Todas las sanciones requieren un motivo obligatorio.',
      errorEn: 'All sanctions require a mandatory reason.'
    };
  }

  if (SEVERE_ACTIONS.has(action) && input.compromisedAccount !== true) {
    return {
      allowed: false,
      errorEs: `Acción denegada: por política de TFLives, Nori **solo** puede ejecutar \`${action}\` en casos de **cuenta comprometida** (hackeada enviando spam/phishing). Para otras infracciones usa \`/warn\` o \`/timeout\`.`,
      errorEn: `Action denied: by TFLives policy, Nori may **only** execute \`${action}\` for a **compromised account** (hacked account sending spam/phishing). For other infractions, use \`/warn\` or \`/timeout\`.`
    };
  }

  return { allowed: true, errorEs: '', errorEn: '' };
}

/**
 * Evalúa si el total de advertencias activas alcanza un umbral de escalado automático.
 * Devuelve la regla más alta alcanzada (exacta o superada cuando `matchExact` es false).
 */
export function evaluateWarnEscalation(
  activeWarnCount: number,
  rules: EscalationRule[] = DEFAULT_ESCALATION_RULES
): EscalationRule | null {
  if (activeWarnCount <= 0 || rules.length === 0) return null;
  const sorted = [...rules]
    .filter((r) => r.warns > 0 && r.timeoutMs > 0)
    .sort((a, b) => a.warns - b.warns);

  let matched: EscalationRule | null = null;
  for (const rule of sorted) {
    if (activeWarnCount === rule.warns) {
      matched = rule;
    }
  }
  return matched;
}
