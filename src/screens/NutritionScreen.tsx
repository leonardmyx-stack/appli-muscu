import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, getSettings } from '../db';
import { ymd } from '../logic/dates';
import type { NutritionDay } from '../types';

const QUICK = [
  { label: 'Dose de whey', g: 25 },
  { label: 'Skyr', g: 15 },
  { label: '2 œufs', g: 12 },
  { label: 'Viande / poisson', g: 30 },
  { label: 'Fromage blanc', g: 15 },
];

export function NutritionScreen() {
  const today = ymd();
  const settings = useLiveQuery(() => getSettings());
  const day = useLiveQuery(() => db.nutrition.get(today), [today]);
  const week = useLiveQuery(() => db.nutrition.orderBy('date').reverse().limit(7).toArray(), []) ?? [];
  const [custom, setCustom] = useState('');
  const [steps, setSteps] = useState('');

  const d: NutritionDay = day ?? { date: today, protein: 0, creatine: false, steps: null };
  const put = (p: Partial<NutritionDay>) => db.nutrition.put({ ...d, ...p });
  if (!settings) return null;
  const target = settings.proteinTarget;
  const pct = Math.min(100, (d.protein / target) * 100);
  const stepsAvg = (() => { const s = week.filter(x => x.steps != null); return s.length ? Math.round(s.reduce((a, x) => a + x.steps!, 0) / s.length) : null; })();

  return (
    <div>
      <h1>Nutrition</h1>

      <div className="card">
        <div className="spread"><h3 style={{ margin: 0 }}>Protéines du jour</h3><b style={{ fontSize: 22 }}>{d.protein} <span className="mut small">/ {target} g</span></b></div>
        <div className="gauge" style={{ margin: '12px 0' }}><i style={{ width: pct + '%', background: pct >= 100 ? 'var(--acc)' : 'var(--blue)' }} /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {QUICK.map(q => (
            <button key={q.label} className="btn" onClick={() => put({ protein: d.protein + q.g })}>{q.label}<div className="small mut">+{q.g} g</div></button>
          ))}
          <button className="btn ghost" disabled={!d.protein} onClick={() => put({ protein: 0 })}>Remettre à 0</button>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <input className="field" inputMode="numeric" placeholder="Portion perso (g)" value={custom} onChange={e => setCustom(e.target.value)} />
          <button className="btn sm primary" style={{ flex: 'none' }} disabled={!custom} onClick={() => { put({ protein: Math.max(0, d.protein + Number(custom)) }); setCustom(''); }}>Ajouter</button>
        </div>
        <p className="small mut" style={{ marginBottom: 0 }}>Sans petit-déjeuner : ~40 g le midi, ~45 g au goûter (whey + skyr), ~40 g le soir, ~25 g en soirée (fromage blanc).</p>
      </div>

      <div className="card">
        <div className="spread">
          <div><h3 style={{ margin: 0 }}>Créatine</h3><div className="small mut">3 à 5 g par jour, à n'importe quel moment</div></div>
          <button className={'btn sm ' + (d.creatine ? 'primary' : 'ghost')} style={{ minWidth: 110 }} onClick={() => put({ creatine: !d.creatine })}>{d.creatine ? '✓ Prise' : 'Pas encore'}</button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Pas du jour</h3>
        <div className="row">
          <input className="field" inputMode="numeric" placeholder={d.steps != null ? String(d.steps) : 'Nombre de pas (app Santé)'} value={steps} onChange={e => setSteps(e.target.value)} />
          <button className="btn sm primary" style={{ flex: 'none' }} disabled={!steps} onClick={() => { put({ steps: Number(steps) }); setSteps(''); }}>OK</button>
        </div>
        <p className="small mut" style={{ marginBottom: 0 }}>
          {stepsAvg != null ? `Moyenne 7 jours : ${stepsAvg} pas. ` : 'Première semaine : note juste tes pas pour mesurer ton point de départ. '}
          Ensuite, ajoute 1 000 à 1 500 pas par jour toutes les 1 à 2 semaines, jusqu'à environ {settings.stepsTarget} pas.
        </p>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Repère calories</h3>
        <div style={{ fontSize: 28, fontWeight: 700 }}>≈ {settings.kcalTarget} kcal / jour</div>
        <p className="small mut" style={{ marginBottom: 0 }}>
          Une estimation de départ, ajustée par le bilan hebdo selon ton poids et ton tour de taille. Pas besoin de tout compter : vise surtout les protéines.
          Sommeil : vise 7 h ou plus.
        </p>
      </div>
    </div>
  );
}
