import { describe, expect, it } from 'vitest';
import {
  getEligibleMilestoneRole,
  getLevelFromXp,
  getLevelProgress,
  renderProgressBar,
  sortLeaderboardTop10,
  xpRequiredForLevel
} from '../src/modules/levels/calculator';

describe('Cálculo de niveles, hitos y Top 10 determinístico', () => {
  it('calcula correctamente la XP requerida y el nivel', () => {
    expect(xpRequiredForLevel(0)).toBe(0);
    expect(xpRequiredForLevel(1)).toBe(100);
    expect(xpRequiredForLevel(2)).toBe(300);
    expect(getLevelFromXp(0)).toBe(0);
    expect(getLevelFromXp(99)).toBe(0);
    expect(getLevelFromXp(100)).toBe(1);
    expect(getLevelFromXp(299)).toBe(1);
    expect(getLevelFromXp(300)).toBe(2);
  });

  it('calcula barra y proporción de progreso', () => {
    const progress = getLevelProgress(200);
    expect(progress.level).toBe(1);
    expect(progress.xpIntoLevel).toBe(100);
    expect(progress.xpNeeded).toBe(200);
    expect(progress.progressRatio).toBeCloseTo(0.5);
    expect(renderProgressBar(0.5, 10)).toBe('█████░░░░░');
  });

  it('mantiene el rol de hito alcanzado (ej. nivel 12 y 18 conservan el rol de nivel 10)', () => {
    const milestones = [
      { level: 10, roleId: 'role-10' },
      { level: 30, roleId: 'role-30' },
      { level: 50, roleId: 'role-50' }
    ];
    expect(getEligibleMilestoneRole(9, milestones)).toBeNull();
    expect(getEligibleMilestoneRole(10, milestones)?.roleId).toBe('role-10');
    expect(getEligibleMilestoneRole(12, milestones)?.roleId).toBe('role-10');
    expect(getEligibleMilestoneRole(18, milestones)?.roleId).toBe('role-10');
    expect(getEligibleMilestoneRole(30, milestones)?.roleId).toBe('role-30');
    expect(getEligibleMilestoneRole(49, milestones)?.roleId).toBe('role-30');
    expect(getEligibleMilestoneRole(55, milestones)?.roleId).toBe('role-50');
  });

  it('ordena estrictamente el Top 10 sin puestos repetidos y desempata por fecha e ID', () => {
    const entries = Array.from({ length: 15 }, (_, i) => ({
      userId: `user-${String(i).padStart(2, '0')}`,
      xp: i === 2 || i === 5 ? 500 : i * 20,
      level: 1,
      reachedXpAt:
        i === 2
          ? new Date('2026-12-19T12:05:00Z')
          : i === 5
            ? new Date('2026-12-19T12:01:00Z')
            : new Date('2026-12-19T12:10:00Z')
    }));

    const top10 = sortLeaderboardTop10(entries);
    expect(top10).toHaveLength(10);
    // Sin puestos repetidos: exactamente [1..10]
    expect(top10.map((e) => e.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Empate en 500 XP: user-05 llegó primero que user-02
    expect(top10[0].userId).toBe('user-05');
    expect(top10[1].userId).toBe('user-02');
  });
});
