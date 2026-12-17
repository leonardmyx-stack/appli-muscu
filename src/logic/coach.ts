// Règles de coaching fixes et lisibles. Fonctions pures, testées dans coach.test.ts.
import type { PlanItem } from '../types';

export interface SetPerf { weight: number | null; reps: number }
export interface SessionPerf { date: string; sets: SetPerf[] }

export interface ExInfo { increment: number; bodyweight?: boolean; unit?: 'reps' | 'sec' }

export interface Suggestion {
  weight: number | null;
  reps: number;
  kind: 'first' | 'up' | 'same' | 'down' | 'bw_top';
  advice: string;
  warning?: string;
}

export function roundTo(x: number, step: number): number {
  if (!step) return Math.round(x * 2) / 2;
  return Math.round(Math.round(x / step) * step * 100) / 100;
}

function workWeight(s: SessionPerf): number | null {
  const ws = s.sets.map(x => x.weight).filter((w): w is number => w != null);
  return ws.length ? Math.max(...ws) : null;
}

/** Score de performance d'une séance pour détecter la stagnation */
export function perfScore(s: SessionPerf): number {
  const total = s.sets.reduce((a, x) => a + x.reps, 0);
  const best = Math.max(0, ...s.sets.map(x => (x.weight ?? 0) * (1 + x.reps / 30)));
  return best * 100 + total;
}

const unitWord = (ex: ExInfo) => (ex.unit === 'sec' ? 's' : ' reps');

/**
 * Propose la charge et les reps de la prochaine séance.
 * history : séances passées de cet exercice, la plus récente en premier.
 */
export function suggest(plan: PlanItem, ex: ExInfo, history: SessionPerf[], exId = ''): Suggestion {
  const h = history.filter(s => s.sets.length > 0);
  const inc = ex.increment;
  const u = unitWord(ex);

  if (h.length === 0) {
    return {
      weight: null, reps: plan.repMin, kind: 'first',
      advice: ex.bodyweight
        ? `Première fois : fais ${plan.repMin} à ${plan.repMax}${u} en gardant 2 ou 3 en réserve.`
        : `Première fois : choisis une charge que tu pourrais soulever 2 ou 3 fois de plus que ${plan.repMin} reps.`,
    };
  }

  const last = h[0];
  const w = workWeight(last);
  let s: Suggestion;

  const allTop = last.sets.length >= Math.min(2, plan.sets) && last.sets.every(x => x.reps >= plan.repMax);
  const under = (p: SessionPerf) => p.sets.filter(x => x.reps < plan.repMin).length >= 2;

  if (allTop) {
    if (inc > 0 && w != null) {
      s = {
        weight: roundTo(w + inc, inc), reps: plan.repMin, kind: 'up',
        advice: `Tu as atteint ${plan.repMax}${u} sur toutes les séries : +${inc} kg et on repart à ${plan.repMin}.`,
      };
    } else {
      s = {
        weight: w, reps: plan.repMax, kind: 'bw_top',
        advice: ex.unit === 'sec'
          ? `Haut de la fourchette atteint : tiens ${plan.repMax} s, puis ajoute 10 s ou un lest la prochaine fois.`
          : `Haut de la fourchette atteint : ajoute un lest ou ralentis la descente.`,
      };
    }
  } else if (h.length >= 2 && under(h[0]) && under(h[1]) && w != null && w > 0) {
    const lowered = Math.min(roundTo(w * 0.925, inc), w - (inc || 0.5));
    s = {
      weight: Math.max(0, lowered), reps: plan.repMin, kind: 'down',
      advice: `Sous ${plan.repMin}${u} sur deux séances de suite : on baisse d'environ 7 % pour retrouver de bonnes séries.`,
    };
  } else {
    const minReps = Math.min(...last.sets.map(x => x.reps));
    const target = Math.max(plan.repMin, Math.min(plan.repMax, minReps + (ex.unit === 'sec' ? 5 : 1)));
    s = {
      weight: w, reps: target, kind: 'same',
      advice: ex.unit === 'sec'
        ? `Même chose que la dernière fois, vise ${target} s.`
        : `Même charge, vise une rep de plus (${target}).`,
    };
  }

  // Stagnation : aucune séance parmi les 3 dernières ne dépasse celle d'avant.
  if (h.length >= 4) {
    const ref = perfScore(h[3]);
    if (Math.max(perfScore(h[0]), perfScore(h[1]), perfScore(h[2])) <= ref) {
      s.warning = "Pas de progrès depuis 3 séances : vérifie d'abord ton sommeil et tes protéines. Si ça continue, essaie une variante.";
    }
  }

  // Tractions : 3 x 5 descentes contrôlées => test de traction complète
  if (exId === 'negative_pullup' && last.sets.filter(x => x.reps >= 5).length >= 3) {
    s.warning = "Tu réussis 3 x 5 descentes contrôlées : essaie une traction complète en début de séance !";
  }

  return s;
}

/** Nombre de séries à faire, selon la période d'adaptation et la semaine allégée */
export function setsFor(planned: number, opts: { startDate: string | null; today: string; deload: boolean }): { sets: number; note?: string } {
  if (opts.deload) return { sets: Math.max(1, Math.ceil(planned / 2)), note: 'Semaine allégée : moitié moins de séries.' };
  if (opts.startDate) {
    const days = (new Date(opts.today).getTime() - new Date(opts.startDate).getTime()) / 86400000;
    if (days < 14) return { sets: Math.max(1, planned - 1), note: "Deux premières semaines : une série de moins, garde 2 ou 3 reps en réserve." };
  }
  return { sets: planned };
}

/** Fatigue : énergie basse sur les 2 derniers bilans et plusieurs exercices en baisse */
export function shouldDeload(energies: number[], exercisesDown: number): boolean {
  return energies.length >= 2 && energies[0] <= 2 && energies[1] <= 2 && exercisesDown >= 2;
}

// ---------- Bilan hebdomadaire ----------
export interface WeekData {
  week: string;               // lundi de la semaine
  avgWeight: number | null;
  waist: number | null;
  sessions: number;
}

export interface CheckinAdvice {
  deltaKcal: number;
  deltaSteps: number;
  text: string;
  reason: string;
}

export const KCAL_FLOOR = 2000;

/**
 * weeks : semaines complètes, de la plus ancienne à la plus récente (on regarde les 4 dernières).
 * loadsStableOrUp : les charges sont stables ou en hausse sur la période.
 */
export function checkinAdvice(weeks: WeekData[], loadsStableOrUp: boolean, kcal: number): CheckinAdvice {
  const withData = weeks.filter(w => w.avgWeight != null);
  const keep = (text: string, reason: string): CheckinAdvice => ({ deltaKcal: 0, deltaSteps: 0, text, reason });

  if (withData.length < 3) {
    return keep('Ne touche pas aux calories pour l\'instant.', 'Il faut au moins 3 semaines de pesées pour juger.');
  }
  const recent = weeks.slice(-4);
  const avgSessions = recent.reduce((a, w) => a + w.sessions, 0) / recent.length;
  const ws = recent.filter(w => w.avgWeight != null);
  if (avgSessions < 3 || ws.length < 3) {
    return keep('Ne change rien aux calories, travaille la régularité.', avgSessions < 3
      ? `Moins de 3 séances par semaine en moyenne (${avgSessions.toFixed(1)}).`
      : 'Pas assez de pesées sur les dernières semaines.');
  }

  const first = ws[0], last = ws[ws.length - 1];
  const n = Math.max(1, ws.length - 1);
  const pctPerWeek = ((last.avgWeight! - first.avgWeight!) / first.avgWeight!) * 100 / n;
  const waists = recent.filter(w => w.waist != null);
  const waistDelta = waists.length >= 2 ? waists[waists.length - 1].waist! - waists[0].waist! : null;

  const clamp = (delta: number): CheckinAdvice => {
    const target = kcal + delta;
    if (target < KCAL_FLOOR) {
      const d = Math.max(0, KCAL_FLOOR - kcal);
      return { deltaKcal: d === 0 ? 0 : -d, deltaSteps: d === 0 ? 1500 : 0, text: d === 0 ? 'Ajoute 1 500 pas par jour plutôt que de baisser les calories.' : `Retire ${d} kcal.`, reason: 'On ne descend jamais sous 2 000 kcal.' };
    }
    return { deltaKcal: delta, deltaSteps: 0, text: delta > 0 ? `Ajoute ${delta} kcal par jour.` : `Retire ${-delta} kcal par jour.`, reason: '' };
  };

  if (pctPerWeek < -0.7) {
    const r = clamp(175);
    return { ...r, reason: `Tu perds ${(-pctPerWeek).toFixed(1)} % par semaine : trop vite, tu risques de perdre du muscle.` };
  }
  if (waistDelta != null && waistDelta <= -0.5 && loadsStableOrUp) {
    return keep('Ne change rien, même si le poids ne bouge pas.', `Ta taille baisse (${waistDelta.toFixed(1)} cm) et tes charges tiennent : la recomposition marche.`);
  }
  const weightStable = Math.abs(pctPerWeek) <= 0.2;
  const waistStable = waistDelta == null || Math.abs(waistDelta) < 0.5;
  if (weightStable && waistStable) {
    const r = clamp(-125);
    return {
      ...r,
      text: r.deltaSteps ? r.text : 'Retire 125 kcal par jour, ou ajoute 1 500 pas par jour.',
      reason: r.reason || 'Poids et taille stables depuis plusieurs semaines.',
    };
  }
  if (pctPerWeek > 0.2 && waistDelta != null && waistDelta >= 0.5) {
    const r = clamp(-175);
    return { ...r, reason: r.reason || 'Poids et taille en hausse.' };
  }
  return keep('Ne change rien, refais le point dans 2 semaines.', 'Les tendances ne sont pas assez nettes.');
}

// ---------- Nutrition ----------
export function mifflin(p: { sex: 'h' | 'f'; weightKg: number; heightCm: number; age: number }): number {
  return Math.round(10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'h' ? 5 : -161));
}
export function startingTargets(p: { sex: 'h' | 'f'; weightKg: number; heightCm: number; age: number }) {
  const bmr = mifflin(p);
  const maintenance = Math.round(bmr * 1.4 / 50) * 50;
  return {
    bmr, maintenance,
    kcal: Math.max(KCAL_FLOOR, maintenance - 250),
    protein: Math.round(p.weightKg * 1.8 / 5) * 5,
  };
}

/** Moyenne mobile sur 7 jours des pesées */
export function movingAverage(points: { date: string; kg: number }[], days = 7): { date: string; kg: number }[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map(p => {
    const t = new Date(p.date).getTime();
    const win = sorted.filter(q => { const d = (t - new Date(q.date).getTime()) / 86400000; return d >= 0 && d < days; });
    return { date: p.date, kg: Math.round(win.reduce((a, q) => a + q.kg, 0) / win.length * 10) / 10 };
  });
}
