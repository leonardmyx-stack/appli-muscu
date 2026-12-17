import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getSettings } from '../db';
import { EX_BY_ID, MUSCLE_LABEL, exName } from '../data/exercises';
import { exerciseHistory, finishWorkout, incrementFor, replaceItem } from '../logic/workout';
import type { SessionPerf } from '../logic/coach';
import { timer } from '../logic/timer';
import { keepAwake } from '../logic/audio';
import { fmtRest } from '../logic/dates';
import { ExerciseInfo } from '../components/ExerciseInfo';
import { Sheet, Stepper, toast } from '../components/ui';
import { TimerBar } from '../components/TimerBar';
import type { SetLog, Workout } from '../types';

export function WorkoutScreen({ workoutId, onFinished }: { workoutId: number; onFinished: (id: number) => void }) {
  const w = useLiveQuery(() => db.workouts.get(workoutId), [workoutId]);
  const sets = useLiveQuery(() => db.sets.where('workoutId').equals(workoutId).toArray(), [workoutId]) ?? [];
  const settings = useLiveQuery(() => getSettings());

  useEffect(() => { keepAwake(true); return () => { keepAwake(false); }; }, []);

  if (!w || !settings) return null;
  return <WorkoutInner w={w} sets={sets} equipment={settings.profile?.equipment ?? []} incFor={(id) => incrementFor(id, settings)} onFinished={onFinished} />;
}

function WorkoutInner({ w, sets, equipment, incFor, onFinished }: {
  w: Workout; sets: SetLog[]; equipment: string[]; incFor: (id: string) => number; onFinished: (id: number) => void;
}) {
  const idx = Math.min(w.current, w.items.length - 1);
  const item = w.items[idx];
  const ex = EX_BY_ID[item.exId];
  const mySets = sets.filter(s => s.exId === item.exId && s.idx >= 0).sort((a, b) => a.idx - b.idx);
  const doneCount = mySets.length;
  const allDone = doneCount >= item.sets;
  const isSec = ex?.unit === 'sec';
  const inc = incFor(item.exId) || (ex?.bodyweight ? 2.5 : 1);

  const lastSet = mySets[mySets.length - 1];
  const [weight, setWeight] = useState<number>(0);
  const [reps, setReps] = useState<number>(0);
  const [hist, setHist] = useState<SessionPerf[]>([]);
  const [sheet, setSheet] = useState<null | 'list' | 'info' | 'swap' | 'pain' | 'note' | 'menu' | { edit: SetLog }>(null);
  const note = useLiveQuery(() => db.notes.get(item.exId), [item.exId]);

  // Préremplissage : dernière série faite aujourd'hui, sinon objectif du jour
  useEffect(() => {
    setWeight(lastSet?.weight ?? item.targetWeight ?? 0);
    setReps(lastSet?.reps ?? item.targetReps);
  }, [item.exId, lastSet?.id, item.targetWeight, item.targetReps]);

  useEffect(() => { exerciseHistory(item.exId, w.id, 1).then(setHist); }, [item.exId, w.id]);

  const save = (patch: Partial<Workout>) => db.workouts.update(w.id!, patch);

  async function validate() {
    await db.sets.add({ workoutId: w.id!, exId: item.exId, idx: doneCount, weight: weight || (ex?.bodyweight ? null : 0), reps, at: new Date().toISOString() });
    const lastOfWorkout = idx === w.items.length - 1 && doneCount + 1 >= item.sets;
    if (!lastOfWorkout) timer.start(item.rest, exName(item.exId));
  }

  async function setRir(v: number | null) {
    await save({ rir: { ...w.rir, [item.exId]: v } });
    if (idx < w.items.length - 1) await save({ current: idx + 1 });
  }

  async function finish() {
    timer.skip();
    await finishWorkout(w);
    onFinished(w.id!);
  }

  const askedRir = item.exId in w.rir;
  const totalSets = w.items.reduce((a, it) => a + it.sets, 0);
  const totalDone = w.items.reduce((a, it) => a + Math.min(it.sets, sets.filter(s => s.exId === it.exId).length), 0);
  const everythingDone = totalDone >= totalSets;

  const alts = useMemo(() => {
    const has = (e: string) => e === 'poids_du_corps' || equipment.includes(e);
    const list = (ex?.alts ?? []).filter(a => EX_BY_ID[a] && EX_BY_ID[a].equipment.every(has));
    // complète avec d'autres exercices du même muscle principal
    if (list.length < 2 && ex) {
      for (const e of Object.values(EX_BY_ID)) {
        if (list.length >= 3) break;
        if (e.id !== ex.id && !list.includes(e.id) && e.muscles[0] === ex.muscles[0] && e.equipment.every(has)) list.push(e.id);
      }
    }
    return list.slice(0, 3);
  }, [item.exId, equipment]);

  async function swap(newId: string, pain = false) {
    const nw = await replaceItem(w, idx, newId);
    await save({ items: nw.items, pain: pain ? [...w.pain, item.exId] : w.pain });
    setSheet(null);
    toast(`Remplacé par ${exName(newId)}`);
  }

  const fmtW = (v: number) => (ex?.bodyweight && !v ? 'PDC' : String(v));
  const timerActive = timer.active();

  return (
    <div className="app">
      <div className="page" style={{ paddingBottom: timerActive ? 130 : 24 }}>
        <div className="spread">
          <button className="btn sm ghost" onClick={() => setSheet('menu')}>✕</button>
          <div className="center" style={{ flex: 2 }}>
            <div className="small mut">Séance {w.dayId}{w.short ? ' · courte' : ''}</div>
            <div className="small">{totalDone}/{totalSets} séries</div>
          </div>
          <button className="btn sm ghost" onClick={() => setSheet('list')}>Liste</button>
        </div>

        <div className="spread" style={{ marginTop: 8 }}>
          <button className="btn sm ghost" disabled={idx === 0} onClick={() => save({ current: idx - 1 })}>‹</button>
          <div className="center" style={{ flex: 4 }}>
            <div className="small mut">Exercice {idx + 1}/{w.items.length}</div>
            <h1 style={{ margin: '2px 0', fontSize: 21, lineHeight: 1.15 }}>{exName(item.exId)}</h1>
          </div>
          <button className="btn sm ghost" disabled={idx === w.items.length - 1} onClick={() => save({ current: idx + 1 })}>›</button>
        </div>
        <div className="center">
          <span className="chip">{MUSCLE_LABEL[ex?.muscles[0] ?? ''] ?? ''}</span>
          <span className="chip">{item.repMin}-{item.repMax}{isSec ? ' s' : ' reps'}</span>
          <span className="chip">repos {fmtRest(item.rest)}</span>
          <button className="chip" style={{ color: 'var(--blue)' }} onClick={() => setSheet('info')}>ⓘ fiche</button>
        </div>

        <div className="card" style={{ marginTop: 8, padding: 12 }}>
          <div className="small mut">Dernière fois</div>
          <div style={{ fontWeight: 600 }}>
            {hist[0] ? hist[0].sets.map(s => `${s.weight ? s.weight + ' kg × ' : ''}${s.reps}${isSec ? ' s' : ''}`).join('  ·  ') : 'Première fois'}
          </div>
          {doneCount === 0 && <div className="small" style={{ marginTop: 6 }}>{item.advice}</div>}
          {item.warning && <div className="small" style={{ marginTop: 6, color: 'var(--warn)' }}>⚠ {item.warning}</div>}
          {note?.text && <div className="small" style={{ marginTop: 6, color: 'var(--blue)' }} onClick={() => setSheet('note')}>📝 {note.text}</div>}
        </div>

        <div className="setdots" style={{ marginBottom: 10 }}>
          {Array.from({ length: Math.max(item.sets, doneCount) }, (_, i) => {
            const s = mySets[i];
            return (
              <button key={i} className={'setdot' + (s ? ' done' : '') + (i === doneCount && !allDone ? ' cur' : '')}
                onClick={() => s && setSheet({ edit: s })}>
                {s ? `${s.weight ? s.weight + '×' : ''}${s.reps}` : `Série ${i + 1}`}
              </button>
            );
          })}
        </div>

        {!allDone || askedRir ? (
          <>
            {(!allDone) && (
              <div className="col">
                <Stepper value={weight} onChange={setWeight} step={inc} unit={ex?.bodyweight ? 'kg de lest' : 'kg'} format={fmtW} />
                <Stepper value={reps} onChange={setReps} step={isSec ? 5 : 1} unit={isSec ? 'secondes' : 'reps'} min={0} />
                <button className="btn primary big" onClick={validate}>Validé · série {doneCount + 1}/{item.sets}</button>
              </div>
            )}
            {allDone && (
              <div className="col">
                {idx < w.items.length - 1
                  ? <button className="btn primary big" onClick={() => save({ current: idx + 1 })}>Exercice suivant ›</button>
                  : <button className="btn primary big" onClick={finish}>Terminer la séance</button>}
                <button className="link" onClick={() => save({ items: w.items.map((it, i) => i === idx ? { ...it, sets: it.sets + 1 } : it) })}>+ Ajouter une série</button>
              </div>
            )}
          </>
        ) : (
          <div className="card acc">
            <h3 style={{ marginTop: 0 }}>Tu aurais pu en faire combien de plus ?</h3>
            <div className="scale">
              {[0, 1, 2, 3].map(v => <button key={v} onClick={() => setRir(v)}>{v === 3 ? '3+' : v}</button>)}
            </div>
            <button className="link" onClick={() => setRir(null)}>Passer la question</button>
          </div>
        )}

        <div className="row" style={{ marginTop: 18 }}>
          <button className="btn sm ghost" onClick={() => setSheet('swap')}>Machine prise</button>
          <button className="btn sm ghost" onClick={() => setSheet('note')}>Note</button>
          <button className="btn sm ghost" onClick={() => setSheet('pain')}>Douleur</button>
        </div>
        {everythingDone && idx < w.items.length - 1 && (
          <button className="btn primary" style={{ marginTop: 14 }} onClick={finish}>Tout est fait : terminer</button>
        )}
      </div>

      <TimerBar />

      {sheet === 'info' && <ExerciseInfo exId={item.exId} onClose={() => setSheet(null)} />}

      {sheet === 'list' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2>Séance {w.dayId}</h2>
          {w.items.map((it, i) => {
            const n = sets.filter(s => s.exId === it.exId).length;
            return (
              <div key={i} className="list-item" onClick={() => { save({ current: i }); setSheet(null); }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: i === idx ? 700 : 500 }}>{exName(it.exId)}</div>
                  <div className="small mut">{it.sets} × {it.repMin}-{it.repMax} · repos {fmtRest(it.rest)}</div>
                </div>
                <span className={n >= it.sets ? 'chip on' : 'chip'}>{n}/{it.sets}</span>
              </div>
            );
          })}
        </Sheet>
      )}

      {sheet === 'swap' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2>Machine prise ?</h2>
          <p className="mut">Remplaçants pour le même muscle, avec ton matériel :</p>
          {alts.length ? alts.map(a => (
            <button key={a} className="btn" style={{ marginBottom: 8 }} onClick={() => swap(a)}>{exName(a)}</button>
          )) : <p>Aucun remplaçant avec ton matériel. Attends quelques minutes ou passe à l'exercice suivant.</p>}
          {item.replacedFrom && <button className="btn ghost" onClick={() => swap(item.replacedFrom!)}>Revenir à {exName(item.replacedFrom)}</button>}
        </Sheet>
      )}

      {sheet === 'pain' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2>Douleur signalée</h2>
          <p>Arrête cet exercice. Une gêne musculaire normale disparaît vite, une douleur articulaire ou vive non. <b>Si elle persiste, consulte un professionnel de santé.</b></p>
          <p className="mut">Remplace-le par :</p>
          {alts.map(a => <button key={a} className="btn" style={{ marginBottom: 8 }} onClick={() => swap(a, true)}>{exName(a)}</button>)}
          <button className="btn ghost" onClick={async () => { await save({ pain: [...w.pain, item.exId], current: Math.min(idx + 1, w.items.length - 1) }); setSheet(null); }}>Sauter cet exercice</button>
        </Sheet>
      )}

      {sheet === 'note' && <NoteSheet exId={item.exId} initial={note?.text ?? ''} onClose={() => setSheet(null)} />}

      {sheet === 'menu' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2>Séance</h2>
          <div className="col">
            <button className="btn primary" onClick={finish}>Terminer et enregistrer</button>
            <button className="btn" onClick={() => setSheet(null)}>Continuer la séance</button>
            <button className="btn danger" onClick={async () => {
              if (!confirm('Supprimer cette séance et ses séries ?')) return;
              timer.skip();
              await db.sets.where('workoutId').equals(w.id!).delete();
              await db.workouts.delete(w.id!);
              onFinished(-1);
            }}>Abandonner (tout effacer)</button>
          </div>
        </Sheet>
      )}

      {sheet && typeof sheet === 'object' && 'edit' in sheet && (
        <EditSetSheet s={sheet.edit} inc={inc} isSec={isSec} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}

function NoteSheet({ exId, initial, onClose }: { exId: string; initial: string; onClose: () => void }) {
  const [t, setT] = useState(initial);
  return (
    <Sheet onClose={onClose}>
      <h2>Note : {exName(exId)}</h2>
      <p className="mut small">Réglage du siège, sensations… Réaffichée la prochaine fois.</p>
      <textarea className="field" rows={4} value={t} onChange={e => setT(e.target.value)} placeholder="Ex. siège cran 4, prise serrée" />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn ghost" onClick={onClose}>Annuler</button>
        <button className="btn primary" onClick={async () => {
          if (t.trim()) await db.notes.put({ exId, text: t.trim() }); else await db.notes.delete(exId);
          onClose();
        }}>Enregistrer</button>
      </div>
    </Sheet>
  );
}

function EditSetSheet({ s, inc, isSec, onClose }: { s: SetLog; inc: number; isSec: boolean; onClose: () => void }) {
  const [wt, setWt] = useState(s.weight ?? 0);
  const [r, setR] = useState(s.reps);
  return (
    <Sheet onClose={onClose}>
      <h2>Corriger la série {s.idx + 1}</h2>
      <div className="col">
        <Stepper value={wt} onChange={setWt} step={inc} unit="kg" />
        <Stepper value={r} onChange={setR} step={isSec ? 5 : 1} unit={isSec ? 'secondes' : 'reps'} />
        <button className="btn primary" onClick={async () => { await db.sets.update(s.id!, { weight: wt, reps: r }); onClose(); }}>Enregistrer</button>
        <button className="btn danger" onClick={async () => {
          await db.sets.delete(s.id!);
          // renumérote les séries restantes
          const rest = (await db.sets.where('workoutId').equals(s.workoutId).toArray()).filter(x => x.exId === s.exId).sort((a, b) => a.idx - b.idx);
          await Promise.all(rest.map((x, i) => db.sets.update(x.id!, { idx: i })));
          onClose();
        }}>Supprimer la série</button>
      </div>
    </Sheet>
  );
}
