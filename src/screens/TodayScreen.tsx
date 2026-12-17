import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, getSettings, patchSettings } from '../db';
import { exName } from '../data/exercises';
import { buildWorkout, checkinDue, deloadSuggested, estimateMinutes, isDeload, orderedDays } from '../logic/workout';
import { DAY, daysBetween, ymd } from '../logic/dates';
import type { ProgramDay } from '../types';

export function TodayScreen({ onStart, onCheckin, onBackup }: { onStart: (id: number) => void; onCheckin: () => void; onBackup: () => void }) {
  const settings = useLiveQuery(() => getSettings());
  const days = useLiveQuery(() => orderedDays()) ?? [];
  const lastCheckin = useLiveQuery(async () => (await db.checkins.orderBy('date').last())?.date, []);
  const deload = useLiveQuery(() => deloadSuggested(), []);
  const recent = useLiveQuery(async () => (await db.workouts.orderBy('startedAt').reverse().filter(w => !!w.endedAt).limit(3).toArray()), []) ?? [];
  const [showAll, setShowAll] = useState(false);

  if (!settings) return null;
  const rot = days.filter(d => !d.optional);
  const next = rot.length ? rot[settings.rotationIndex % rot.length] : undefined;
  const optional = days.filter(d => d.optional);
  const due = checkinDue(settings, lastCheckin);
  const backupDue = !settings.lastBackup || daysBetween(settings.lastBackup, ymd()) >= 7;
  const inDeload = isDeload(settings);

  async function start(day: ProgramDay, short: boolean) {
    const w = await buildWorkout(day, short);
    const id = await db.workouts.add(w);
    onStart(id);
  }

  return (
    <div>
      <h1>Aujourd'hui</h1>

      {due && (
        <div className="card warn">
          <div className="spread"><b>Bilan de la semaine à faire</b><span className="mut small">2 min</span></div>
          <button className="btn warn" style={{ marginTop: 10 }} onClick={onCheckin}>Faire mon bilan</button>
        </div>
      )}

      {deload && (
        <div className="card warn">
          <b>Semaine allégée conseillée</b>
          <p className="small">Ton énergie est basse depuis 2 bilans et plusieurs exercices baissent. Une semaine avec moitié moins de séries va te faire récupérer.</p>
          <div className="row">
            <button className="btn sm warn" onClick={() => patchSettings({ deloadUntil: ymd(new Date(Date.now() + 6 * DAY)) })}>Accepter</button>
            <button className="btn sm ghost" onClick={() => patchSettings({ deloadDismissedAt: ymd() })}>Non merci</button>
          </div>
        </div>
      )}
      {inDeload && <div className="card"><b>Semaine allégée en cours</b><p className="small mut">Moitié moins de séries jusqu'au {settings.deloadUntil}.</p></div>}

      {next ? (
        <div className="card acc">
          <div className="small mut">Prochaine séance</div>
          <h2 style={{ margin: '4px 0' }}>Séance {next.id} · {next.name}</h2>
          <p className="mut small" style={{ margin: '4px 0 12px' }}>
            Environ {estimateMinutes(next)} min · {next.items.length} exercices · échauffement 5 min puis 2 ou 3 séries progressives sur {exName(next.items[0]?.exId)}
          </p>
          <button className="btn primary big" onClick={() => start(next, false)}>Commencer</button>
          <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => start(next, true)}>Version courte · ~{estimateMinutes(next, true)} min</button>
          <button className="link" onClick={() => setShowAll(!showAll)}>{showAll ? 'Masquer' : 'Voir'} les exercices</button>
          {showAll && next.items.map((it, i) => (
            <div key={i} className="small" style={{ padding: '4px 0' }}>{exName(it.exId)} <span className="mut">· {it.sets} × {it.repMin}-{it.repMax}</span></div>
          ))}
        </div>
      ) : <p>Aucune séance dans le programme. Ajoute-en dans les réglages.</p>}

      {optional.map(d => (
        <div className="card" key={d.id}>
          <div className="spread">
            <div><b>Séance {d.id}</b><div className="small mut">{d.name} · ~{estimateMinutes(d)} min · ne décale pas la rotation</div></div>
          </div>
          <button className="btn" style={{ marginTop: 10 }} onClick={() => start(d, false)}>Faire la séance {d.id}</button>
        </div>
      ))}

      <details className="card">
        <summary className="mut">Faire une autre séance que celle proposée</summary>
        <div className="col" style={{ marginTop: 10 }}>
          {rot.filter(d => d.id !== next?.id).map(d => (
            <button key={d.id} className="btn ghost" onClick={() => start(d, false)}>Séance {d.id} · {d.name}</button>
          ))}
        </div>
      </details>

      {recent.length > 0 && (
        <>
          <h2>Dernières séances</h2>
          {recent.map(w => (
            <div key={w.id} className="list-item">
              <div style={{ flex: 1 }}>Séance {w.dayId}{w.short ? ' (courte)' : ''}</div>
              <div className="small mut">{new Date(w.startedAt).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</div>
            </div>
          ))}
        </>
      )}

      {backupDue && (
        <div className="card" style={{ marginTop: 16 }}>
          <b>Pense à sauvegarder</b>
          <p className="small mut">Tes données ne sont que sur ce téléphone. Une sauvegarde par semaine évite de tout perdre.</p>
          <button className="btn sm" onClick={onBackup}>Sauvegarder maintenant</button>
        </div>
      )}
    </div>
  );
}
