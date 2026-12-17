import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, db, exportAll, getSettings, importAll, patchSettings, wipeAll, ensureSeed } from '../db';
import { DEFAULT_PROGRAM } from '../data/program';
import { EXERCISES, EX_BY_ID, MUSCLE_LABEL, exName } from '../data/exercises';
import { ProfileForm } from './Onboarding';
import { Sheet, Stepper, toast } from '../components/ui';
import { SOUND_LABELS, getSound, playNow, setSound, type SoundKind } from '../logic/audio';
import { buildReport } from '../logic/report';
import { fmtRest, ymd } from '../logic/dates';
import { startingTargets } from '../logic/coach';
import type { PlanItem, ProgramDay } from '../types';

export async function doExport() {
  const json = await exportAll();
  const name = `muscu-sauvegarde-${ymd()}.json`;
  const file = new File([json], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  try {
    if (nav.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    await patchSettings({ lastBackup: ymd() });
    toast('Sauvegarde créée');
  } catch (e) {
    if ((e as Error).name !== 'AbortError') toast('Échec de la sauvegarde : ' + (e as Error).message);
  }
}

export function SettingsScreen() {
  const s = useLiveQuery(() => getSettings());
  const days = useLiveQuery(() => db.program.orderBy('order').toArray(), []) ?? [];
  const [sheet, setSheet] = useState<null | 'profile' | { day: string }>(null);
  const [sound, setSnd] = useState<SoundKind>(getSound());
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => {}); }, []);

  if (!s) return null;
  const rot = days.filter(d => !d.optional);

  return (
    <div>
      <h1>Réglages</h1>

      <div className="card">
        <div className="spread"><h3 style={{ margin: 0 }}>Profil</h3><button className="btn sm" onClick={() => setSheet('profile')}>Modifier</button></div>
        {s.profile && <p className="small mut" style={{ marginBottom: 0 }}>{s.profile.age} ans · {s.profile.heightCm} cm · {s.profile.sessionsPerWeek} séances/sem.</p>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Objectifs</h3>
        <label className="lbl">Calories par jour</label>
        <Stepper value={s.kcalTarget} step={50} min={2000} unit="kcal (jamais sous 2 000)" onChange={v => patchSettings({ kcalTarget: v })} />
        <label className="lbl">Protéines par jour</label>
        <Stepper value={s.proteinTarget} step={5} unit="g" onChange={v => patchSettings({ proteinTarget: v })} />
        <label className="lbl">Objectif de pas</label>
        <Stepper value={s.stepsTarget} step={500} unit="pas" onChange={v => patchSettings({ stepsTarget: v })} />
        {s.profile && <button className="link" onClick={() => { const t = startingTargets(s.profile!); patchSettings({ kcalTarget: t.kcal, proteinTarget: t.protein }); toast(`Recalculé : maintenance ≈ ${t.maintenance} kcal`); }}>Recalculer depuis le profil</button>}
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Son de fin de repos</h3>
        <div className="row">
          {(Object.keys(SOUND_LABELS) as SoundKind[]).map(k => (
            <button key={k} className={'btn sm ' + (sound === k ? 'primary' : 'ghost')} onClick={() => { setSound(k); setSnd(k); playNow(k); }}>{SOUND_LABELS[k]}</button>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Programme</h3>
        <label className="lbl">Prochaine séance</label>
        <div className="scale">
          {rot.map((d, i) => <button key={d.id} className={s.rotationIndex % rot.length === i ? 'on' : ''} onClick={() => patchSettings({ rotationIndex: i })}>{d.id}</button>)}
        </div>
        {days.map(d => (
          <div key={d.id} className="list-item" onClick={() => setSheet({ day: d.id })}>
            <div style={{ flex: 1 }}><b>Séance {d.id}</b>{d.optional && <span className="mut"> · facultative</span>}<div className="small mut">{d.name} · {d.items.length} exercices</div></div>
            <span className="mut">›</span>
          </div>
        ))}
        <button className="link" onClick={async () => {
          if (!confirm('Remettre le programme de départ ? Tes séances passées sont gardées.')) return;
          await db.program.clear(); await db.program.bulkPut(DEFAULT_PROGRAM); toast('Programme réinitialisé');
        }}>Remettre le programme de départ</button>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Coach</h3>
        <p className="small mut">Copie un résumé de tes séances et bilans, à coller dans Claude pour avoir un avis.</p>
        <button className="btn" onClick={async () => {
          const t = await buildReport();
          try { await navigator.clipboard.writeText(t); toast('Bilan copié, colle-le dans Claude'); }
          catch { await navigator.share?.({ text: t }).catch(() => {}); }
        }}>Copier mon bilan</button>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Sauvegarde</h3>
        <p className="small mut">
          Tes données (photos comprises) ne sont que sur ce téléphone.
          Dernière sauvegarde : {s.lastBackup ?? 'jamais'}. Stockage protégé : {persisted == null ? '?' : persisted ? 'oui' : 'non'}.
        </p>
        <div className="col">
          <button className="btn primary" onClick={doExport}>Exporter mes données</button>
          <label className="btn ghost" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            Importer une sauvegarde
            <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async e => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (!confirm('Importer remplace toutes les données actuelles. Continuer ?')) return;
              try { await importAll(await f.text()); toast('Données importées'); } catch (err) { toast((err as Error).message); }
            }} />
          </label>
          <button className="btn danger" onClick={async () => {
            if (!confirm('Tout effacer sur ce téléphone ? Exporte d\'abord si tu veux garder tes données.')) return;
            await wipeAll(); await ensureSeed(); await db.settings.put(DEFAULT_SETTINGS); toast('Données effacées');
          }}>Tout effacer</button>
        </div>
      </div>

      <p className="small mut center">Muscu · application perso, hors ligne</p>

      {sheet === 'profile' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2>Profil</h2>
          <ProfileForm initial={s.profile} submitLabel="Enregistrer" onSave={async p => { await patchSettings({ profile: p }); setSheet(null); toast('Profil enregistré'); }} />
        </Sheet>
      )}
      {sheet && typeof sheet === 'object' && (
        <DayEditor day={days.find(d => d.id === sheet.day)!} overrides={s.incrementOverrides} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}

function DayEditor({ day, overrides, onClose }: { day: ProgramDay; overrides: Record<string, number>; onClose: () => void }) {
  const [d, setD] = useState<ProgramDay>(day);
  const [edit, setEdit] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const save = async (nd: ProgramDay) => { setD(nd); await db.program.put(nd); };
  const setItem = (i: number, p: Partial<PlanItem>) => save({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, ...p } : it)) });
  const move = (i: number, dir: -1 | 1) => {
    const items = [...d.items]; const j = i + dir;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    save({ ...d, items });
  };

  if (edit != null) {
    const it = d.items[edit];
    const inc = overrides[it.exId] ?? EX_BY_ID[it.exId]?.increment ?? 2.5;
    return (
      <Sheet onClose={() => setEdit(null)}>
        <h2>{exName(it.exId)}</h2>
        <label className="lbl">Exercice</label>
        <select className="field" value={it.exId} onChange={e => setItem(edit, { exId: e.target.value })}>
          {EXERCISES.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <label className="lbl">Séries</label>
        <Stepper value={it.sets} step={1} min={1} unit="séries" onChange={v => setItem(edit, { sets: v })} />
        <label className="lbl">Fourchette de reps (bas)</label>
        <Stepper value={it.repMin} step={1} min={1} unit="minimum" onChange={v => setItem(edit, { repMin: Math.min(v, it.repMax) })} />
        <label className="lbl">Fourchette de reps (haut)</label>
        <Stepper value={it.repMax} step={1} min={1} unit="maximum" onChange={v => setItem(edit, { repMax: Math.max(v, it.repMin) })} />
        <label className="lbl">Repos</label>
        <Stepper value={it.rest} step={15} min={15} unit="repos" format={fmtRest} onChange={v => setItem(edit, { rest: v })} />
        <label className="lbl">Palier de charge pour cet exercice</label>
        <Stepper value={inc} step={0.5} min={0} unit="kg" onChange={async v => {
          const s = await getSettings();
          await patchSettings({ incrementOverrides: { ...s.incrementOverrides, [it.exId]: v } });
        }} />
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn danger" onClick={() => { save({ ...d, items: d.items.filter((_, j) => j !== edit) }); setEdit(null); }}>Retirer</button>
          <button className="btn primary" onClick={() => setEdit(null)}>OK</button>
        </div>
      </Sheet>
    );
  }

  if (adding) {
    return (
      <Sheet onClose={() => setAdding(false)}>
        <h2>Ajouter un exercice</h2>
        {Object.keys(MUSCLE_LABEL).map(m => {
          const list = EXERCISES.filter(e => e.muscles[0] === m);
          if (!list.length) return null;
          return (
            <div key={m}>
              <h3>{MUSCLE_LABEL[m]}</h3>
              {list.map(e => (
                <div key={e.id} className="list-item" onClick={() => { save({ ...d, items: [...d.items, { exId: e.id, sets: 3, repMin: 8, repMax: 12, rest: 90 }] }); setAdding(false); }}>{e.name}</div>
              ))}
            </div>
          );
        })}
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose}>
      <h2>Séance {d.id}</h2>
      <label className="lbl">Nom</label>
      <input className="field" value={d.name} onChange={e => save({ ...d, name: e.target.value })} />
      {d.items.map((it, i) => (
        <div key={i} className="list-item">
          <div style={{ flex: 1 }} onClick={() => setEdit(i)}>
            <div>{exName(it.exId)}</div>
            <div className="small mut">{it.sets} × {it.repMin}-{it.repMax} · repos {fmtRest(it.rest)}</div>
          </div>
          <button className="btn sm ghost" onClick={() => move(i, -1)}>↑</button>
          <button className="btn sm ghost" onClick={() => move(i, 1)}>↓</button>
        </div>
      ))}
      <div className="col" style={{ marginTop: 10 }}>
        <button className="btn" onClick={() => setAdding(true)}>+ Ajouter un exercice</button>
        <button className="btn primary" onClick={onClose}>Terminé</button>
      </div>
    </Sheet>
  );
}
