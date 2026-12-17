import { EX_BY_ID, MUSCLE_LABEL, exName, videoSearchUrl } from '../data/exercises';
import { Sheet } from './ui';

export function ExerciseInfo({ exId, onClose }: { exId: string; onClose: () => void }) {
  const ex = EX_BY_ID[exId];
  if (!ex) return null;
  return (
    <Sheet onClose={onClose}>
      <h2>{ex.name}</h2>
      <div>{ex.muscles.map((m, i) => <span key={m} className={'chip' + (i === 0 ? ' on' : '')}>{MUSCLE_LABEL[m]}</span>)}</div>
      <h3>Mise en place</h3>
      <p>{ex.setup}</p>
      <h3>Les 3 consignes clés</h3>
      <ol>{ex.cues.map(c => <li key={c} style={{ marginBottom: 6 }}>{c}</li>)}</ol>
      <h3>Erreurs classiques</h3>
      <ul>{ex.errors.map(c => <li key={c} style={{ marginBottom: 6 }}>{c}</li>)}</ul>
      <h3>Remplaçants</h3>
      <p className="mut">{ex.alts.map(exName).join(', ')}</p>
      <a className="link" href={videoSearchUrl(exId)} target="_blank" rel="noreferrer">Chercher une vidéo de la technique ↗</a>
      <button className="btn" style={{ marginTop: 12 }} onClick={onClose}>Fermer</button>
    </Sheet>
  );
}
