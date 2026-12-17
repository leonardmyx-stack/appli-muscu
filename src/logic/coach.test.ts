import { describe, expect, it } from 'vitest';
import { checkinAdvice, movingAverage, roundTo, setsFor, shouldDeload, startingTargets, suggest, type SessionPerf, type WeekData } from './coach';

const plan = { exId: 'bench', sets: 3, repMin: 6, repMax: 10, rest: 150 };
const bar = { increment: 2.5 };
const S = (date: string, ...sets: [number | null, number][]): SessionPerf => ({ date, sets: sets.map(([weight, reps]) => ({ weight, reps })) });

describe('progression des charges', () => {
  it('première fois : pas de charge imposée, consigne 2-3 reps en réserve', () => {
    const s = suggest(plan, bar, []);
    expect(s.kind).toBe('first');
    expect(s.weight).toBeNull();
    expect(s.advice).toMatch(/2 ou 3/);
  });

  it('haut de fourchette sur toutes les séries : + palier et retour en bas', () => {
    const s = suggest(plan, bar, [S('2026-01-08', [60, 10], [60, 10], [60, 10])]);
    expect(s).toMatchObject({ kind: 'up', weight: 62.5, reps: 6 });
  });

  it('palier réglable par exercice', () => {
    const s = suggest(plan, { increment: 1 }, [S('d', [10, 10], [10, 11], [10, 12])]);
    expect(s.weight).toBe(11);
  });

  it('sinon : même charge, une rep de plus que la série la plus faible', () => {
    const s = suggest(plan, bar, [S('d', [60, 9], [60, 8], [60, 7])]);
    expect(s).toMatchObject({ kind: 'same', weight: 60, reps: 8 });
  });

  it('cible plafonnée au haut de la fourchette', () => {
    const s = suggest(plan, bar, [S('d', [60, 10], [60, 10], [60, 9])]);
    expect(s.reps).toBe(10);
  });

  it('sous le bas de la fourchette 2 séances de suite : baisse de 5 à 10 %', () => {
    const s = suggest(plan, bar, [S('2', [80, 5], [80, 4], [80, 6]), S('1', [80, 6], [80, 5], [80, 5])]);
    expect(s.kind).toBe('down');
    expect(s.weight!).toBeLessThanOrEqual(80 * 0.95);
    expect(s.weight!).toBeGreaterThanOrEqual(80 * 0.9);
    expect(s.reps).toBe(6);
  });

  it('une seule mauvaise séance ne fait pas baisser', () => {
    const s = suggest(plan, bar, [S('2', [80, 5], [80, 4]), S('1', [80, 8], [80, 7])]);
    expect(s.kind).toBe('same');
  });

  it('stagnation sur 3 séances : alerte sommeil et protéines', () => {
    const h = [S('4', [60, 8], [60, 7]), S('3', [60, 8], [60, 7]), S('2', [60, 7], [60, 7]), S('1', [60, 8], [60, 8])];
    expect(suggest(plan, bar, h).warning).toMatch(/sommeil/);
  });

  it('pas d’alerte si une séance récente progresse', () => {
    const h = [S('4', [62.5, 8], [62.5, 7]), S('3', [60, 8], [60, 7]), S('2', [60, 7], [60, 7]), S('1', [60, 8], [60, 8])];
    expect(suggest(plan, bar, h).warning).toBeUndefined();
  });

  it('tractions : 3 x 5 négatives => test de traction complète', () => {
    const p = { exId: 'negative_pullup', sets: 3, repMin: 3, repMax: 5, rest: 120 };
    const s = suggest(p, { increment: 0, bodyweight: true }, [S('d', [null, 5], [null, 5], [null, 5])], 'negative_pullup');
    expect(s.warning).toMatch(/traction complète/);
  });

  it('poids du corps au sommet : propose lest ou tempo, pas de charge inventée', () => {
    const p = { exId: 'knee_raise', sets: 3, repMin: 8, repMax: 15, rest: 75 };
    const s = suggest(p, { increment: 0, bodyweight: true }, [S('d', [null, 15], [null, 15], [null, 15])]);
    expect(s.kind).toBe('bw_top');
    expect(s.weight).toBeNull();
  });

  it('arrondi au palier', () => {
    expect(roundTo(74.1, 2.5)).toBe(75);
    expect(roundTo(73.7, 2)).toBe(74);
  });
});

describe('séries par séance', () => {
  it('deux premières semaines : une série de moins', () => {
    expect(setsFor(4, { startDate: '2026-01-01', today: '2026-01-10', deload: false }).sets).toBe(3);
    expect(setsFor(4, { startDate: '2026-01-01', today: '2026-01-20', deload: false }).sets).toBe(4);
  });
  it('semaine allégée : moitié moins', () => {
    expect(setsFor(4, { startDate: null, today: '2026-01-20', deload: true }).sets).toBe(2);
    expect(setsFor(3, { startDate: null, today: '2026-01-20', deload: true }).sets).toBe(2);
  });
  it('fatigue', () => {
    expect(shouldDeload([2, 1], 2)).toBe(true);
    expect(shouldDeload([2, 3], 3)).toBe(false);
    expect(shouldDeload([1, 1], 1)).toBe(false);
  });
});

describe('bilan hebdomadaire', () => {
  const W = (avg: number | null, waist: number | null, sessions = 4, week = ''): WeekData => ({ week, avgWeight: avg, waist, sessions });

  it('moins de 3 semaines : ne rien toucher', () => {
    expect(checkinAdvice([W(80, 90), W(79.5, 90)], true, 2400).deltaKcal).toBe(0);
  });
  it('moins de 3 séances par semaine : régularité', () => {
    const r = checkinAdvice([W(80, 90, 2), W(80, 90, 2), W(80, 90, 2)], true, 2400);
    expect(r.deltaKcal).toBe(0);
    expect(r.text).toMatch(/régularité/);
  });
  it('perte trop rapide : + 150 à 200 kcal', () => {
    const r = checkinAdvice([W(80, 90), W(79.2, 89.5), W(78.4, 89), W(77.6, 88.5)], true, 2400);
    expect(r.deltaKcal).toBeGreaterThanOrEqual(150);
    expect(r.deltaKcal).toBeLessThanOrEqual(200);
  });
  it('taille en baisse et charges stables : rien', () => {
    const r = checkinAdvice([W(80, 90), W(80, 89.5), W(80.1, 89.2), W(80, 88.8)], true, 2400);
    expect(r.deltaKcal).toBe(0);
    expect(r.reason).toMatch(/recomposition/);
  });
  it('taille et poids stables : - 100 à 150 kcal', () => {
    const r = checkinAdvice([W(80, 90), W(80.1, 90), W(80, 90.2), W(80.05, 90)], true, 2400);
    expect(r.deltaKcal).toBeLessThanOrEqual(-100);
    expect(r.deltaKcal).toBeGreaterThanOrEqual(-150);
  });
  it('taille et poids en hausse : - 150 à 200 kcal', () => {
    const r = checkinAdvice([W(80, 90), W(80.4, 90.4), W(80.8, 90.8), W(81.2, 91.2)], true, 2400);
    expect(r.deltaKcal).toBeLessThanOrEqual(-150);
    expect(r.deltaKcal).toBeGreaterThanOrEqual(-200);
  });
  it('garde-fou : jamais sous 2 000 kcal', () => {
    const r = checkinAdvice([W(80, 90), W(80.4, 90.4), W(80.8, 90.8), W(81.2, 91.2)], true, 2050);
    expect(2050 + r.deltaKcal).toBeGreaterThanOrEqual(2000);
    const r2 = checkinAdvice([W(80, 90), W(80.4, 90.4), W(80.8, 90.8), W(81.2, 91.2)], true, 2000);
    expect(r2.deltaKcal).toBe(0);
    expect(r2.deltaSteps).toBe(1500);
  });
  it('autre cas : refaire le point dans 2 semaines', () => {
    const r = checkinAdvice([W(80, 90), W(80.3, 90), W(80.6, 89.9), W(80.9, 90)], false, 2400);
    expect(r.text).toMatch(/2 semaines/);
  });
});

describe('nutrition', () => {
  it('Mifflin-St Jeor x 1,4 et 1,8 g/kg', () => {
    const t = startingTargets({ sex: 'h', weightKg: 70, heightCm: 175, age: 30 });
    expect(t.bmr).toBe(1649);
    expect(t.maintenance).toBe(2300);
    expect(t.protein).toBe(125);
    expect(t.kcal).toBe(2050);
  });
  it('moyenne mobile 7 jours', () => {
    const m = movingAverage([{ date: '2026-01-01', kg: 80 }, { date: '2026-01-03', kg: 81 }, { date: '2026-01-10', kg: 79 }]);
    expect(m.map(x => x.kg)).toEqual([80, 80.5, 79]);
  });
});
