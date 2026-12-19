export interface LevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpNeeded: number;
  progressRatio: number;
}

export interface LeaderboardEntry {
  userId: string;
  xp: number;
  level: number;
  reachedXpAt: Date | string | number;
}

export interface RankedLeaderboardEntry extends LeaderboardEntry {
  rank: number;
}

export interface LevelMilestone {
  level: number;
  roleId: string;
}

/**
 * XP total acumulada necesaria para alcanzar `level`.
 * L0 = 0, L1 = 100, L2 = 300, L3 = 600, L10 = 5500, etc.
 */
export function xpRequiredForLevel(level: number): number {
  if (level <= 0) return 0;
  return 50 * level * level + 50 * level;
}

export function getLevelFromXp(totalXp: number): number {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 0;
  while (xpRequiredForLevel(level + 1) <= safeXp) {
    level += 1;
  }
  return level;
}

export function getLevelProgress(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  const level = getLevelFromXp(safeXp);
  const currentLevelXp = xpRequiredForLevel(level);
  const nextLevelXp = xpRequiredForLevel(level + 1);
  const xpIntoLevel = safeXp - currentLevelXp;
  const xpNeeded = nextLevelXp - currentLevelXp;
  const progressRatio = xpNeeded > 0 ? Math.min(1, Math.max(0, xpIntoLevel / xpNeeded)) : 1;

  return {
    level,
    totalXp: safeXp,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel,
    xpNeeded,
    progressRatio
  };
}

export function renderProgressBar(ratio: number, length = 12): string {
  const clamped = Math.min(1, Math.max(0, ratio));
  const filled = Math.round(clamped * length);
  return `${'█'.repeat(filled)}${'░'.repeat(Math.max(0, length - filled))}`;
}

function toTimestamp(value: Date | string | number): number {
  if (typeof value === 'number') return value;
  const ms = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
}

/**
 * Ordena y devuelve ESTRICTAMENTE el Top 10 sin puestos repetidos.
 * Desempate determinístico:
 * 1) xp DESC
 * 2) reachedXpAt ASC (quien alcanzó ese puntaje primero gana)
 * 3) userId ASC (desempate final determinístico)
 */
export function sortLeaderboardTop10(entries: LeaderboardEntry[]): RankedLeaderboardEntry[] {
  const sorted = [...entries].sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    const tA = toTimestamp(a.reachedXpAt);
    const tB = toTimestamp(b.reachedXpAt);
    if (tA !== tB) return tA - tB;
    return a.userId.localeCompare(b.userId);
  });

  return sorted.slice(0, 10).map((entry, idx) => ({
    ...entry,
    rank: idx + 1
  }));
}

/**
 * Devuelve el rol de hito más alto alcanzado por el usuario.
 * Ejemplo: con metas [10, 30, 50], un usuario nivel 12 o 18 conserva el rol de nivel 10.
 */
export function getEligibleMilestoneRole(
  level: number,
  milestones: LevelMilestone[]
): LevelMilestone | null {
  const eligible = milestones
    .filter((m) => m.level <= level && m.roleId)
    .sort((a, b) => b.level - a.level);
  return eligible[0] ?? null;
}
