import { useState } from 'react';
import { db, patchSettings } from '../db';
import { EQUIPMENT_LABEL } from '../data/exercises';
import { startingTargets } from '../logic/coach';
import { DAY_NAMES, ymd } from '../logic/dates';
import type { Equipment, Profile } from '../types';

const ALL_EQ: Equipment[] = ['barre', 'halteres', 'rack', 'banc', 'poulie', 'machine', 'barre_traction'];

export function ProfileForm({ initial, onSave, submitLabel }: { initial?: Profile | null; onSave: (p: Profile) => void; submitLabel: string }) {
  const [p, setP] = useState<Partial<Profile>>(initial ?? { sex: 'h', sessionsPerWeek: 4, equipment: [...ALL_EQ], checkinDay: 0 });
  const num = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => setP({ ...p, [k]: e.target.value === '' ? undefined : Number(e.target.value.replace(',', '.')) });
  const ok = p.age && p.heightCm && p.weightKg && p.waistCm;
  const toggle = (eq: Equipment) => setP({ ...p, equipment: p.equipment?.includes(eq) ? p.equipment.filter(x => x !== eq) : [...(p.equipment ?? []), eq] });

  return (
    <div>
      <div className="row">
        <div><label className="lbl">Âge</label><input className="field" inputMode="numeric" value={p.age ?? ''} onChange={num('age')} /></div>
        <div><label className="lbl">Taille (cm)</label><input className="field" inputMode="numeric" value={p.heightCm ?? ''} onChange={num('heightCm')} /></div>
      </div>
      <div className="row">
        <div><label className="lbl">Poids (kg)</label><input className="field" inputMode="decimal" value={p.weightKg ?? ''} onChange={num('weightKg')} /></div>
        <div><label className="lbl">Tour de taille (cm)</label><input className="field" inputMode="decimal" value={p.waistCm ?? ''} onChange={num('waistCm')} /></div>
      </div>
      <label className="lbl">Sexe (pour le calcul des calories)</label>
      <div className="scale">
        <button className={p.sex === 'h' ? 'on' : ''} onClick={() => setP({ ...p, sex: 'h' })}>Homme</button>
        <button className={p.sex === 'f' ? 'on' : ''} onClick={() => setP({ ...p, sex: 'f' })}>Femme</button>
      </div>
      <label className="lbl">Séances par semaine</label>
      <div className="scale">{[3, 4, 5].map(n => <button key={n} className={p.sessionsPerWeek === n ? 'on' : ''} onClick={() => setP({ ...p, sessionsPerWeek: n })}>{n}</button>)}</div>
      <label className="lbl">Matériel de ta salle</label>
      <div>{ALL_EQ.map(eq => <button key={eq} className={'chip' + (p.equipment?.includes(eq) ? ' on' : '')} onClick={() => toggle(eq)}>{EQUIPMENT_LABEL[eq]}</button>)}</div>
      <label className="lbl">Jour du bilan hebdo</label>
      <select className="field" value={p.checkinDay} onChange={e => setP({ ...p, checkinDay: Number(e.target.value) })}>
        {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
      </select>
      <button className="btn primary big" style={{ marginTop: 20 }} disabled={!ok} onClick={() => onSave(p as Profile)}>{submitLabel}</button>
    </div>
  );
}

export function Onboarding() {
  return (
    <div className="app"><div className="page">
      <h1>Salut 👋</h1>
      <p className="mut">Quelques infos pour régler ton programme. Elles restent uniquement sur ce téléphone, et tout est modifiable plus tard dans les réglages.</p>
      <ProfileForm submitLabel="C'est parti" onSave={async p => {
        const t = startingTargets(p);
        await db.weighins.put({ date: ymd(), kg: p.weightKg });
        await patchSettings({ profile: p, kcalTarget: t.kcal, proteinTarget: t.protein });
      }} />
    </div></div>
  );
}
