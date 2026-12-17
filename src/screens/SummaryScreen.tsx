import { useEffect, useState } from 'react';
import { db } from '../db';
import { EX_BY_ID } from '../data/exercises';
import { PHYSIO } from '../data/physio';
import { workoutSummary, type Summary } from '../logic/workout';
import { fmtDuration } from '../logic/dates';
import { MUSCLE_LABEL } from '../data/exercises';
import type { Workout } from '../types';

export function SummaryScreen({ workoutId, onClose }: { workoutId: number; onClose: () => void }) {
  const [w, setW] = useState<Workout>();
  const [s, setS] = useState<Summary>();
  const [fact, setFact] = useState<{ muscle: string; text: string }>();

  useEffect(() => {
    (async () => {
      const wo = await db.workouts.get(workoutId);
      if (!wo) return;
      setW(wo);
      setS(await workoutSummary(wo));
      const muscles = [...new Set(wo.items.map(i => EX_BY_ID[i.exId]?.muscles[0]).filter(Boolean))] as string[];
      const m = muscles[Math.floor(Math.random() * muscles.length)] ?? 'general';
      const list = PHYSIO[m] ?? PHYSIO.general;
      setFact({ muscle: MUSCLE_LABEL[m] ?? 'Récupération', text: list[Math.floor(Math.random() * list.length)] });
    })();
  }, [workoutId]);

  if (!w || !s) return null;
  const diff = s.prevVolume ? Math.round(((s.volume - s.prevVolume) / s.prevVolume) * 100) : null;

  return (
    <div className="app"><div className="page">
      <h1>Bien joué 💪</h1>
      <div className="card acc">
        <div className="row center">
          <div><div style={{ fontSize: 28, fontWeight: 700 }}>{fmtDuration(s.durationMs)}</div><div className="small mut">durée</div></div>
          <div><div style={{ fontSize: 28, fontWeight: 700 }}>{s.setsDone}</div><div className="small mut">séries</div></div>
          <div><div style={{ fontSize: 28, fontWeight: 700 }}>{Math.round(s.volume)}</div><div className="small mut">kg soulevés</div></div>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Comparé à la dernière séance {w.dayId}</h3>
        {diff == null ? <p className="mut">Première séance {w.dayId} : c'est ta référence.</p>
          : <p>{diff >= 0 ? `+${diff} %` : `${diff} %`} de charge totale {diff >= 0 ? '📈' : ''}</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Records battus</h3>
        {s.prs.length ? s.prs.map(p => <p key={p} style={{ margin: '6px 0' }}>🏆 {p}</p>) : <p className="mut">Pas de record cette fois, la régularité fait le travail.</p>}
      </div>

      {fact && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Le savais-tu ? · {fact.muscle}</h3>
          <p style={{ margin: 0 }}>{fact.text}</p>
        </div>
      )}

      <button className="btn primary big" onClick={onClose}>Terminer</button>
    </div></div>
  );
}
