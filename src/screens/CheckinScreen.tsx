import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, getSettings, patchSettings } from '../db';
import { checkinAdvice, type CheckinAdvice } from '../logic/coach';
import { loadTrend, weeklyData } from '../logic/workout';
import { daysBetween, weekStart, ymd } from '../logic/dates';
import { Scale } from '../components/ui';
import { PhotoAdder } from './ProgressScreen';

export function CheckinScreen({ onDone }: { onDone: () => void }) {
  const settings = useLiveQuery(() => getSettings());
  const weekW = useLiveQuery(() => db.weighins.where('date').aboveOrEqual(weekStart(new Date())).toArray(), []) ?? [];
  const lastPhoto = useLiveQuery(async () => (await db.photos.orderBy('date').last())?.date, []);
  const [kg, setKg] = useState('');
  const [waist, setWaist] = useState('');
  const [energy, setEnergy] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null);
  const [advice, setAdvice] = useState<CheckinAdvice | null>(null);

  if (!settings) return null;
  const photoDue = !lastPhoto || daysBetween(lastPhoto, ymd()) >= 28;
  const early = !settings.startDate || daysBetween(settings.startDate, ymd()) < 28;

  async function compute() {
    if (kg) await db.weighins.put({ date: ymd(), kg: Number(kg.replace(',', '.')) });
    const today = ymd();
    const w = waist ? Number(waist.replace(',', '.')) : null;
    // semaines complètes + la semaine en cours
    const weeks = await weeklyData(5);
    const curStart = weekStart(new Date());
    const cur = (await db.weighins.where('date').aboveOrEqual(curStart).toArray());
    const sessions = (await db.workouts.toArray()).filter(x => x.endedAt && ymd(x.startedAt) >= curStart).length;
    weeks.push({ week: curStart, avgWeight: cur.length ? cur.reduce((a, x) => a + x.kg, 0) / cur.length : null, waist: w, sessions });
    const t = await loadTrend();
    const a = checkinAdvice(weeks.filter(x => x.avgWeight != null || x.sessions > 0), t.down <= t.up, settings!.kcalTarget);
    await db.checkins.put({ date: today, waist: w, energy: energy ?? 3, sleep: sleep ?? 3, advice: `${a.text} ${a.reason}` });
    setAdvice(a);
  }

  if (advice) {
    const change = advice.deltaKcal !== 0 || advice.deltaSteps !== 0;
    return (
      <div>
        <h1>Bilan fait ✅</h1>
        <div className="card acc">
          <h3 style={{ marginTop: 0 }}>Conseil</h3>
          <p style={{ fontSize: 18, fontWeight: 600 }}>{advice.text}</p>
          <p className="mut">{advice.reason}</p>
          {change && (
            <div className="row">
              <button className="btn primary" onClick={async () => {
                await patchSettings({ kcalTarget: settings!.kcalTarget + advice.deltaKcal, stepsTarget: settings!.stepsTarget + advice.deltaSteps });
                onDone();
              }}>Appliquer</button>
              <button className="btn ghost" onClick={onDone}>Refuser</button>
            </div>
          )}
        </div>
        {early && <p className="small mut">La créatine peut faire monter un peu le poids les premières semaines (eau dans les muscles). Ce n'est pas du gras.</p>}
        {(sleep ?? 3) <= 2 && <p className="small">😴 Sommeil bas : viser 7 h ou plus aide autant la perte de gras que la prise de muscle.</p>}
        {!change && <button className="btn primary" onClick={onDone}>OK</button>}
      </div>
    );
  }

  return (
    <div>
      <h1>Bilan de la semaine</h1>
      <p className="mut small">Moins de 2 minutes. Pèse-toi le matin à jeun, idéalement 3 fois ou plus dans la semaine.</p>

      <label className="lbl">Poids ce matin (kg) · {weekW.length} pesée{weekW.length > 1 ? 's' : ''} cette semaine</label>
      <input className="field" inputMode="decimal" value={kg} onChange={e => setKg(e.target.value)} placeholder="ex. 80,4" />

      <label className="lbl">Tour de taille au nombril (cm)</label>
      <input className="field" inputMode="decimal" value={waist} onChange={e => setWaist(e.target.value)} />

      <label className="lbl">Énergie cette semaine</label>
      <Scale value={energy} onChange={setEnergy} />
      <label className="lbl">Sommeil cette semaine</label>
      <Scale value={sleep} onChange={setSleep} />

      {photoDue && (
        <div className="card" style={{ marginTop: 16 }}>
          <b>Photos du mois</b>
          <p className="small mut">Toutes les 4 semaines : face, profil, dos. Même lumière, même heure.</p>
          <PhotoAdder />
        </div>
      )}

      <button className="btn primary big" style={{ marginTop: 18 }} disabled={!energy || !sleep} onClick={compute}>Voir mon conseil</button>
      <button className="link" onClick={onDone}>Plus tard</button>
    </div>
  );
}
