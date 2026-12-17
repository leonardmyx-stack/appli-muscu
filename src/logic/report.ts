import { db, getSettings } from '../db';
import { exName } from '../data/exercises';
import { weeklyData } from './workout';
import { ymd } from './dates';

/** Résumé texte à coller dans Claude pour avoir un avis (en attendant le coach IA intégré) */
export async function buildReport(): Promise<string> {
  const s = await getSettings();
  const p = s.profile;
  const L: string[] = [];
  L.push(`Mon bilan muscu (généré le ${new Date().toLocaleDateString('fr-FR')})`);
  L.push('Objectif : recomposition corporelle (perdre du gras, prendre du muscle).');
  if (p) L.push(`Profil : ${p.age} ans, ${p.heightCm} cm, ${p.sessionsPerWeek} séances/semaine visées.`);
  L.push(`Cibles actuelles : ${s.kcalTarget} kcal, ${s.proteinTarget} g de protéines, ${s.stepsTarget} pas.`);
  if (s.startDate) L.push(`Programme commencé le ${s.startDate}.`);

  L.push('', 'Semaines (poids moyen, taille, séances) :');
  for (const w of await weeklyData(6)) {
    L.push(`- semaine du ${w.week} : ${w.avgWeight ? w.avgWeight.toFixed(1) + ' kg' : '—'}, ${w.waist ? w.waist + ' cm' : '—'}, ${w.sessions} séance(s)`);
  }

  const checks = (await db.checkins.orderBy('date').reverse().limit(4).toArray());
  if (checks.length) {
    L.push('', 'Derniers bilans :');
    for (const c of checks) L.push(`- ${c.date} : énergie ${c.energy}/5, sommeil ${c.sleep}/5. Conseil donné : ${c.advice}`);
  }

  const nut = await db.nutrition.where('date').aboveOrEqual(ymd(new Date(Date.now() - 7 * 86400000))).toArray();
  if (nut.length) {
    const avg = Math.round(nut.reduce((a, x) => a + x.protein, 0) / nut.length);
    const crea = nut.filter(x => x.creatine).length;
    const st = nut.filter(x => x.steps != null);
    L.push('', `Nutrition 7 derniers jours : ${avg} g de protéines/jour en moyenne, créatine ${crea}/${nut.length} jours${st.length ? `, ${Math.round(st.reduce((a, x) => a + x.steps!, 0) / st.length)} pas/jour` : ''}.`);
  }

  const wos = (await db.workouts.orderBy('startedAt').reverse().filter(w => !!w.endedAt).limit(6).toArray());
  if (wos.length) {
    L.push('', 'Dernières séances :');
    for (const w of wos) {
      const sets = await db.sets.where('workoutId').equals(w.id!).toArray();
      L.push(`- ${ymd(w.startedAt)} séance ${w.dayId}${w.short ? ' (courte)' : ''}${w.pain.length ? `, douleur signalée sur ${w.pain.map(exName).join(', ')}` : ''}`);
      const ids = [...new Set(sets.map(x => x.exId))];
      for (const id of ids) {
        const ss = sets.filter(x => x.exId === id).sort((a, b) => a.idx - b.idx);
        const rir = w.rir[id];
        L.push(`  · ${exName(id)} : ${ss.map(x => (x.weight ? `${x.weight}×` : '') + x.reps).join(', ')}${rir != null ? ` (encore ${rir} possible${rir > 1 ? 's' : ''})` : ''}`);
      }
    }
  }
  L.push('', "Peux-tu analyser ma progression et me dire quoi ajuster ? Explique-moi tes raisons.");
  return L.join('\n');
}
