import { db, getSettings, patchSettings } from '../db';
import { EX_BY_ID } from '../data/exercises';
import type { ProgramDay, SetLog, Settings, Workout, WorkoutItem } from '../types';
import { perfScore, setsFor, shouldDeload, suggest, type SessionPerf, type WeekData } from './coach';
import { DAY, weekStart, ymd } from './dates';

export function incrementFor(exId: string, s: Settings): number {
  return s.incrementOverrides[exId] ?? EX_BY_ID[exId]?.increment ?? 2.5;
}

/** Séances passées d'un exercice, la plus récente en premier */
export async function exerciseHistory(exId: string, excludeWorkoutId?: number, limit = 6): Promise<SessionPerf[]> {
  const sets = await db.sets.where('exId').equals(exId).toArray();
  const byW = new Map<number, SetLog[]>();
  for (const s of sets) {
    if (s.workoutId === excludeWorkoutId) continue;
    if (!byW.has(s.workoutId)) byW.set(s.workoutId, []);
    byW.get(s.workoutId)!.push(s);
  }
  return [...byW.values()]
    .map(list => ({ date: list[0].at, sets: list.sort((a, b) => a.idx - b.idx).map(x => ({ weight: x.weight, reps: x.reps })) }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

export async function orderedDays(): Promise<ProgramDay[]> {
  return db.program.orderBy('order').toArray();
}

export async function nextDay(): Promise<ProgramDay | undefined> {
  const s = await getSettings();
  const rot = (await orderedDays()).filter(d => !d.optional);
  if (!rot.length) return undefined;
  return rot[s.rotationIndex % rot.length];
}

export function estimateMinutes(day: ProgramDay, short = false): number {
  const items = short ? day.items.slice(0, 3) : day.items;
  let sec = 5 * 60; // échauffement
  for (const it of items) {
    const sets = short ? 3 : it.sets;
    sec += sets * 45 + (sets - 1) * it.rest + 60;
  }
  return Math.round(sec / 60 / 5) * 5;
}

export function isDeload(s: Settings, today = ymd()): boolean {
  return !!s.deloadUntil && today <= s.deloadUntil;
}

export async function buildWorkout(day: ProgramDay, short: boolean): Promise<Workout> {
  const s = await getSettings();
  const today = ymd();
  const deload = isDeload(s, today);
  const plan = short ? day.items.slice(0, 3).map(i => ({ ...i, sets: 3 })) : day.items;
  const items: WorkoutItem[] = [];
  for (const p of plan) {
    items.push(await planItem(p, s, today, deload, short));
  }
  return {
    dayId: day.id, dayName: day.name, startedAt: new Date().toISOString(), endedAt: null,
    short, items, current: 0, rir: {}, pain: [],
  };
}

export async function planItem(p: WorkoutItem | ProgramDay['items'][number], s: Settings, today: string, deload: boolean, keepSets = false): Promise<WorkoutItem> {
  const ex = EX_BY_ID[p.exId];
  const hist = await exerciseHistory(p.exId);
  const sug = suggest(p, { increment: incrementFor(p.exId, s), bodyweight: ex?.bodyweight, unit: ex?.unit }, hist, p.exId);
  const sf = keepSets ? { sets: p.sets } : setsFor(p.sets, { startDate: s.startDate ?? today, today, deload });
  return {
    exId: p.exId, sets: sf.sets, repMin: p.repMin, repMax: p.repMax, rest: p.rest,
    targetWeight: sug.weight, targetReps: sug.reps,
    advice: sf.note ? `${sug.advice} ${sf.note}` : sug.advice,
    warning: sug.warning,
  };
}

/** Remplace un exercice dans la séance en cours, en gardant séries, reps et repos */
export async function replaceItem(w: Workout, index: number, newExId: string): Promise<Workout> {
  const s = await getSettings();
  const old = w.items[index];
  const item = await planItem({ ...old, exId: newExId }, s, ymd(), false, true);
  item.replacedFrom = old.replacedFrom ?? old.exId;
  const items = [...w.items];
  items[index] = item;
  return { ...w, items };
}

export async function finishWorkout(w: Workout) {
  await db.workouts.update(w.id!, { endedAt: new Date().toISOString() });
  const s = await getSettings();
  const days = await orderedDays();
  const day = days.find(d => d.id === w.dayId);
  const patch: Partial<Settings> = {};
  if (day && !day.optional) {
    const rot = days.filter(d => !d.optional);
    patch.rotationIndex = rot.findIndex(d => d.id === day.id) + 1; // on reprend après la séance faite
  }
  if (!s.startDate) patch.startDate = ymd(w.startedAt);
  await patchSettings(patch);
}

export async function activeWorkout(): Promise<Workout | undefined> {
  const all = await db.workouts.filter(w => !w.endedAt).toArray();
  return all.sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
}

// ---------- Records et comparaisons ----------
export interface Summary {
  durationMs: number;
  prs: string[];
  volume: number;
  prevVolume: number | null;
  setsDone: number;
}

export async function workoutSummary(w: Workout): Promise<Summary> {
  const sets = await db.sets.where('workoutId').equals(w.id!).toArray();
  const volume = sets.reduce((a, s) => a + (s.weight ?? 0) * s.reps, 0);
  const prs: string[] = [];
  const exIds = [...new Set(sets.map(s => s.exId))];
  for (const exId of exIds) {
    const mine = sets.filter(s => s.exId === exId);
    const before = (await db.sets.where('exId').equals(exId).toArray()).filter(s => s.workoutId !== w.id);
    if (!before.length) continue;
    const bestW = Math.max(...before.map(s => s.weight ?? 0));
    const myW = Math.max(...mine.map(s => s.weight ?? 0));
    if (myW > bestW) { prs.push(`${EX_BY_ID[exId]?.name ?? exId} : ${myW} kg, ta charge la plus lourde`); continue; }
    const repsAt = (list: SetLog[], kg: number) => Math.max(0, ...list.filter(s => (s.weight ?? 0) === kg).map(s => s.reps));
    if (myW === bestW && repsAt(mine, myW) > repsAt(before, myW)) {
      prs.push(`${EX_BY_ID[exId]?.name ?? exId} : ${repsAt(mine, myW)} reps à ${myW || 'poids du corps'}${myW ? ' kg' : ''}`);
    }
  }
  const prev = (await db.workouts.where('dayId').equals(w.dayId).toArray())
    .filter(x => x.endedAt && x.id !== w.id && x.startedAt < w.startedAt)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  let prevVolume: number | null = null;
  if (prev) {
    const ps = await db.sets.where('workoutId').equals(prev.id!).toArray();
    prevVolume = ps.reduce((a, s) => a + (s.weight ?? 0) * s.reps, 0);
  }
  const end = w.endedAt ? new Date(w.endedAt).getTime() : Date.now();
  return { durationMs: end - new Date(w.startedAt).getTime(), prs, volume, prevVolume, setsDone: sets.length };
}

// ---------- Statistiques hebdo ----------
export async function weeklyData(nWeeks = 6): Promise<WeekData[]> {
  const today = new Date();
  const thisWeek = weekStart(today);
  const weeks: WeekData[] = [];
  const weigh = await db.weighins.toArray();
  const checks = await db.checkins.toArray();
  const wos = (await db.workouts.toArray()).filter(w => w.endedAt);
  for (let i = nWeeks; i >= 1; i--) {
    const start = ymd(new Date(new Date(thisWeek).getTime() - i * 7 * DAY));
    const end = ymd(new Date(new Date(start).getTime() + 7 * DAY));
    const ws = weigh.filter(x => x.date >= start && x.date < end);
    const cs = checks.filter(x => x.date >= start && x.date < end && x.waist != null);
    weeks.push({
      week: start,
      avgWeight: ws.length ? ws.reduce((a, x) => a + x.kg, 0) / ws.length : null,
      waist: cs.length ? cs[cs.length - 1].waist : null,
      sessions: wos.filter(w => ymd(w.startedAt) >= start && ymd(w.startedAt) < end).length,
    });
  }
  // On garde à partir de la première semaine avec des données
  const firstIdx = weeks.findIndex(w => w.avgWeight != null || w.sessions > 0);
  return firstIdx < 0 ? [] : weeks.slice(firstIdx);
}

/** Compte les exercices en hausse / en baisse (dernière séance vs celle d'il y a ~2 semaines) */
export async function loadTrend(): Promise<{ up: number; down: number }> {
  const sets = await db.sets.toArray();
  const exIds = [...new Set(sets.map(s => s.exId))];
  let up = 0, down = 0;
  for (const exId of exIds) {
    const h = await exerciseHistory(exId, undefined, 4);
    if (h.length < 2) continue;
    const a = perfScore(h[0]), b = perfScore(h[h.length - 1]);
    if (a > b * 1.01) up++; else if (a < b * 0.97) down++;
  }
  return { up, down };
}

export async function deloadSuggested(): Promise<boolean> {
  const checks = (await db.checkins.toArray()).sort((a, b) => b.date.localeCompare(a.date));
  const s = await getSettings();
  if (isDeload(s)) return false;
  if (s.deloadDismissedAt && (Date.now() - new Date(s.deloadDismissedAt).getTime()) < 14 * DAY) return false;
  const t = await loadTrend();
  return shouldDeload(checks.slice(0, 2).map(c => c.energy), t.down);
}

export function checkinDue(s: Settings, lastCheckin: string | undefined, today = new Date()): boolean {
  if (!s.profile || !s.startDate) return false;
  const day = s.profile.checkinDay;
  // date du dernier jour de bilan passé (aujourd'hui compris)
  const d = new Date(today);
  while (d.getDay() !== day) d.setDate(d.getDate() - 1);
  const due = ymd(d);
  if (s.startDate && due < s.startDate) return false;
  return !lastCheckin || lastCheckin < due;
}
