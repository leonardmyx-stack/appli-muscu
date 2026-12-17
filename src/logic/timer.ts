// Chrono de repos : on stocke l'heure de fin, jamais un compteur.
import { useEffect, useState } from 'react';
import { cancelScheduled, clearScheduledRefs, hasScheduled, playNow, scheduleAt, unlockAudio } from './audio';

export interface TimerState { endAt: number | null; pausedLeft: number | null; total: number; label: string; finishedAt: number | null }
const KEY = 'rest-timer';
const empty: TimerState = { endAt: null, pausedLeft: null, total: 0, label: '', finishedAt: null };

let state: TimerState = (() => { try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return empty; } })();
const subs = new Set<() => void>();
function set(s: TimerState) { state = s; localStorage.setItem(KEY, JSON.stringify(s)); subs.forEach(f => f()); }

export const timer = {
  get: () => state,
  start(sec: number, label = '') {
    unlockAudio();
    const endAt = Date.now() + sec * 1000;
    set({ endAt, pausedLeft: null, total: sec, label, finishedAt: null });
    scheduleAt(endAt);
  },
  add(sec: number) {
    if (state.pausedLeft != null) return set({ ...state, pausedLeft: Math.max(1000, state.pausedLeft + sec * 1000), total: Math.max(15, state.total + sec) });
    if (!state.endAt) return;
    const endAt = Math.max(Date.now() + 1000, state.endAt + sec * 1000);
    set({ ...state, endAt, total: Math.max(15, state.total + sec) });
    scheduleAt(endAt);
  },
  pause() {
    if (!state.endAt) return;
    cancelScheduled();
    set({ ...state, pausedLeft: Math.max(0, state.endAt - Date.now()), endAt: null });
  },
  resume() {
    if (state.pausedLeft == null) return;
    unlockAudio();
    const endAt = Date.now() + state.pausedLeft;
    set({ ...state, endAt, pausedLeft: null });
    scheduleAt(endAt);
  },
  skip() { cancelScheduled(); set({ ...empty }); },
  dismiss() { set({ ...state, finishedAt: null }); },
  remaining(): number {
    if (state.endAt) return Math.max(0, state.endAt - Date.now());
    if (state.pausedLeft != null) return state.pausedLeft;
    return 0;
  },
  active: () => state.endAt != null || state.pausedLeft != null,
};

// Boucle : détecte la fin, même après un retour d'arrière-plan
function loop() {
  if (state.endAt && Date.now() >= state.endAt) {
    const late = Date.now() - state.endAt > 1500;
    const sched = hasScheduled();
    clearScheduledRefs();
    if (!sched || late) playNow();
    set({ ...empty, finishedAt: Date.now() });
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

export function useTimer() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force(x => x + 1);
    subs.add(f);
    const id = setInterval(f, 250);
    return () => { subs.delete(f); clearInterval(id); };
  }, []);
  return state;
}
