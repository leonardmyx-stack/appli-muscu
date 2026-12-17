// Sons doux générés (pas de fichier), et écran allumé pendant la séance.
let ctx: AudioContext | null = null;
let scheduled: OscillatorNode[] = [];

export type SoundKind = 'carillon' | 'gong' | 'goutte';
export const SOUND_LABELS: Record<SoundKind, string> = { carillon: 'Carillon', gong: 'Gong', goutte: 'Goutte' };

export function getSound(): SoundKind {
  return (localStorage.getItem('sound') as SoundKind) || 'carillon';
}
export function setSound(k: SoundKind) { localStorage.setItem('sound', k); }

export function unlockAudio() {
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  try { if (nav.audioSession) nav.audioSession.type = 'playback'; } catch { /* rien */ }
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  const o = ctx.createOscillator(), g = ctx.createGain();
  g.gain.value = 0.0001; o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.05);
}

function note(c: AudioContext, t: number, f: number, dur: number, vol: number, nodes: OscillatorNode[]) {
  ([[1, 1], [2, 0.25], [3, 0.08]] as const).forEach(([h, a]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f * h;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol * a, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur / h);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.05);
    nodes.push(o);
  });
}

function play(kind: SoundKind, t: number): OscillatorNode[] {
  if (!ctx) return [];
  const n: OscillatorNode[] = [];
  if (kind === 'gong') { note(ctx, t, 196, 3, 0.45, n); note(ctx, t, 294, 2.5, 0.15, n); }
  else if (kind === 'goutte') { note(ctx, t, 1047, 0.35, 0.25, n); note(ctx, t + 0.25, 1319, 0.5, 0.25, n); }
  else { note(ctx, t, 659, 1.4, 0.35, n); note(ctx, t + 0.35, 880, 1.8, 0.35, n); }
  return n;
}

export function playNow(kind: SoundKind = getSound()) {
  unlockAudio();
  if (ctx) play(kind, ctx.currentTime + 0.03);
}

/** Programme le son à l'heure de fin (peut sonner même écran verrouillé selon l'iPhone) */
export function scheduleAt(endAt: number) {
  cancelScheduled();
  if (!ctx) return;
  const delay = (endAt - Date.now()) / 1000;
  if (delay > 0) scheduled = play(getSound(), ctx.currentTime + delay);
}
export function cancelScheduled() {
  scheduled.forEach(o => { try { o.stop(); } catch { /* déjà arrêté */ } });
  scheduled = [];
}
export function hasScheduled() { return scheduled.length > 0; }
export function clearScheduledRefs() { scheduled = []; }
export function resumeAudio() { if (ctx && ctx.state !== 'running') ctx.resume(); }

// ---------- Écran allumé ----------
let lock: WakeLockSentinel | null = null;
let wanted = false;
export async function keepAwake(on: boolean) {
  wanted = on;
  if (!on) { try { await lock?.release(); } catch { /* rien */ } lock = null; return; }
  if (!('wakeLock' in navigator) || lock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { /* refusé */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    resumeAudio();
    if (wanted) keepAwake(true);
  }
});
