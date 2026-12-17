import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db, getSettings } from '../db';
import { EX_BY_ID, MUSCLE_LABEL, exName } from '../data/exercises';
import { movingAverage } from '../logic/coach';
import { weekStart, ymd } from '../logic/dates';
import { LineChart, Sheet, shortDate, toast } from '../components/ui';
import type { Photo } from '../types';

export function ProgressScreen() {
  const settings = useLiveQuery(() => getSettings());
  const weigh = useLiveQuery(() => db.weighins.orderBy('date').toArray(), []) ?? [];
  const checks = useLiveQuery(() => db.checkins.orderBy('date').toArray(), []) ?? [];
  const sets = useLiveQuery(() => db.sets.toArray(), []) ?? [];
  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const [exId, setExId] = useState<string>('');
  const [kg, setKg] = useState('');

  const ma = movingAverage(weigh).map(p => ({ x: p.date, y: p.kg }));
  const waist = [
    ...(settings?.profile && settings.startDate ? [{ x: settings.startDate, y: settings.profile.waistCm }] : []),
    ...checks.filter(c => c.waist != null).map(c => ({ x: c.date, y: c.waist! })),
  ];

  const doneExIds = useMemo(() => [...new Set(sets.map(s => s.exId))], [sets]);
  const curEx = exId || doneExIds[0] || '';
  const exPoints = useMemo(() => {
    const byW = new Map<number, number>();
    for (const s of sets.filter(s => s.exId === curEx)) byW.set(s.workoutId, Math.max(byW.get(s.workoutId) ?? 0, s.weight ?? s.reps));
    return [...byW.entries()]
      .map(([wid, v]) => ({ x: workouts.find(w => w.id === wid)?.startedAt ?? '', y: v }))
      .filter(p => p.x).sort((a, b) => a.x.localeCompare(b.x));
  }, [sets, workouts, curEx]);
  const exIsLoad = !EX_BY_ID[curEx]?.bodyweight;

  // Séries par muscle (muscle principal), semaine en cours et précédente
  const muscleSets = useMemo(() => {
    const ws = weekStart(new Date());
    const prev = ymd(new Date(new Date(ws).getTime() - 7 * 86400000));
    const cur: Record<string, number> = {}, old: Record<string, number> = {};
    for (const s of sets) {
      const m = EX_BY_ID[s.exId]?.muscles[0];
      if (!m) continue;
      const d = ymd(s.at);
      if (d >= ws) cur[m] = (cur[m] ?? 0) + 1;
      else if (d >= prev) old[m] = (old[m] ?? 0) + 1;
    }
    return { cur, old };
  }, [sets]);
  const maxSets = Math.max(10, ...Object.values(muscleSets.cur), ...Object.values(muscleSets.old));

  return (
    <div>
      <h1>Progrès</h1>

      <div className="card">
        <div className="spread"><h3 style={{ margin: 0 }}>Poids (moyenne 7 jours)</h3><span className="mut small">{weigh.length ? `${weigh[weigh.length - 1].kg} kg le ${shortDate(weigh[weigh.length - 1].date)}` : ''}</span></div>
        <LineChart points={ma} unit="kg" />
        <div className="row" style={{ marginTop: 8 }}>
          <input className="field" inputMode="decimal" placeholder="Pesée du jour (kg)" value={kg} onChange={e => setKg(e.target.value)} />
          <button className="btn sm primary" style={{ flex: 'none' }} disabled={!kg} onClick={async () => {
            await db.weighins.put({ date: ymd(), kg: Number(kg.replace(',', '.')) }); setKg(''); toast('Pesée enregistrée');
          }}>Ajouter</button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Tour de taille</h3>
        <LineChart points={waist} unit="cm" color="var(--blue)" />
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{exIsLoad ? 'Charge' : 'Reps'} par exercice</h3>
        {doneExIds.length ? (
          <>
            <select className="field" value={curEx} onChange={e => setExId(e.target.value)}>
              {doneExIds.map(id => <option key={id} value={id}>{exName(id)}</option>)}
            </select>
            <LineChart points={exPoints} unit={exIsLoad ? 'kg' : 'reps'} />
          </>
        ) : <p className="mut small">Les courbes apparaissent après tes premières séances.</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Séries par muscle</h3>
        <p className="small mut" style={{ marginTop: 0 }}>Cette semaine (vert) et la semaine dernière (gris).</p>
        {Object.keys(MUSCLE_LABEL).map(m => {
          const c = muscleSets.cur[m] ?? 0, o = muscleSets.old[m] ?? 0;
          if (!c && !o) return null;
          return (
            <div key={m} style={{ marginBottom: 8 }}>
              <div className="spread small"><span>{MUSCLE_LABEL[m]}</span><span className="mut">{c} · {o}</span></div>
              <div className="gauge" style={{ height: 8 }}><i style={{ width: (c / maxSets) * 100 + '%' }} /></div>
              <div className="gauge" style={{ height: 4, marginTop: 2 }}><i style={{ width: (o / maxSets) * 100 + '%', background: 'var(--mut)' }} /></div>
            </div>
          );
        })}
      </div>

      <Calendar dates={workouts.filter(w => w.endedAt).map(w => ymd(w.startedAt))} />
      <Photos />
    </div>
  );
}

function Calendar({ dates }: { dates: string[] }) {
  const [offset, setOffset] = useState(0);
  const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + offset);
  const y = base.getFullYear(), m = base.getMonth();
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const n = new Date(y, m + 1, 0).getDate();
  const set = new Set(dates);
  const count = dates.filter(d => d.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).length;
  return (
    <div className="card">
      <div className="spread">
        <button className="btn sm ghost" onClick={() => setOffset(offset - 1)}>‹</button>
        <b>{base.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })} · {count} séance{count > 1 ? 's' : ''}</b>
        <button className="btn sm ghost" disabled={offset >= 0} onClick={() => setOffset(offset + 1)}>›</button>
      </div>
      <div className="cal" style={{ marginTop: 10 }}>
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <div key={i} className="hd">{d}</div>)}
        {Array.from({ length: first }, (_, i) => <div key={'e' + i} />)}
        {Array.from({ length: n }, (_, i) => {
          const d = `${y}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
          return <div key={d} className={set.has(d) ? 'on' : ''}>{i + 1}</div>;
        })}
      </div>
    </div>
  );
}

const POSES: Photo['pose'][] = ['face', 'profil', 'dos'];

function Photos() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), []) ?? [];
  const [pose, setPose] = useState<Photo['pose']>('face');
  const [adding, setAdding] = useState(false);
  const list = photos.filter(p => p.pose === pose);
  const before = list[0], after = list[list.length - 1];
  return (
    <div className="card">
      <div className="spread"><h3 style={{ margin: 0 }}>Photos avant / après</h3><button className="btn sm" onClick={() => setAdding(true)}>+ Photos</button></div>
      <div style={{ margin: '10px 0' }}>{POSES.map(p => <button key={p} className={'chip' + (p === pose ? ' on' : '')} onClick={() => setPose(p)}>{p}</button>)}</div>
      {list.length ? (
        <div className="photos">
          <div><img src={before.dataUrl} alt={`avant ${pose}`} /><div className="small mut center">{shortDate(before.date)}</div></div>
          {list.length > 1 ? <div><img src={after.dataUrl} alt={`après ${pose}`} /><div className="small mut center">{shortDate(after.date)}</div></div> : <div className="mut small center" style={{ alignSelf: 'center' }}>La photo « après » viendra dans 4 semaines.</div>}
        </div>
      ) : <p className="mut small">Aucune photo. Elles restent sur ce téléphone et ne sont jamais envoyées.</p>}
      {adding && <Sheet onClose={() => setAdding(false)}><h2>Photos du jour</h2><PhotoAdder /><button className="btn" style={{ marginTop: 12 }} onClick={() => setAdding(false)}>Terminé</button></Sheet>}
    </div>
  );
}

export function PhotoAdder() {
  const today = ymd();
  const taken = useLiveQuery(() => db.photos.where('date').equals(today).toArray(), [today]) ?? [];
  return (
    <div className="row">
      {POSES.map(p => {
        const done = taken.some(t => t.pose === p);
        return (
          <label key={p} className={'btn sm ' + (done ? 'primary' : 'ghost')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {done ? '✓ ' : ''}{p}
            <input type="file" accept="image/*" capture="user" style={{ display: 'none' }} onChange={async e => {
              const f = e.target.files?.[0];
              if (!f) return;
              const dataUrl = await compress(f);
              const old = taken.find(t => t.pose === p);
              if (old) await db.photos.delete(old.id!);
              await db.photos.add({ date: today, pose: p, dataUrl });
              toast(`Photo ${p} enregistrée`);
            }} />
          </label>
        );
      })}
    </div>
  );
}

async function compress(file: File, max = 1000): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
