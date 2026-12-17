import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { MuscuDB, ensureSeed, exportAll, importAll, wipeAll } from './db';

describe('export / import', () => {
  it('exporter, effacer puis importer redonne exactement les mêmes données', async () => {
    const d = new MuscuDB('test-roundtrip');
    await ensureSeed(d);
    const wid = await d.workouts.add({ dayId: 'A', dayName: 'x', startedAt: '2026-01-01T10:00:00Z', endedAt: '2026-01-01T11:00:00Z', short: false, items: [], current: 0, rir: { bench: 2 }, pain: [] });
    await d.sets.bulkAdd([{ workoutId: wid, exId: 'bench', idx: 0, weight: 60, reps: 8, at: '2026-01-01T10:05:00Z' }]);
    await d.notes.put({ exId: 'bench', text: 'siège 3' });
    await d.weighins.put({ date: '2026-01-01', kg: 80 });
    await d.photos.add({ date: '2026-01-01', pose: 'face', dataUrl: 'data:image/jpeg;base64,AAAA' });
    await d.nutrition.put({ date: '2026-01-01', protein: 120, creatine: true, steps: 5000 });

    const before = await exportAll(d);
    await wipeAll(d);
    expect(await d.sets.count()).toBe(0);
    await importAll(before, d);
    const after = await exportAll(d);
    const strip = (s: string) => { const o = JSON.parse(s); delete o.exportedAt; return o; };
    expect(strip(after)).toEqual(strip(before));
  });

  it('refuse un fichier qui n’est pas une sauvegarde', async () => {
    const d = new MuscuDB('test-bad');
    await expect(importAll('{"foo":1}', d)).rejects.toThrow();
  });
});
