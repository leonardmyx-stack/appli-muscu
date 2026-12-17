import Dexie, { type Table } from 'dexie';
import type { Checkin, Note, NutritionDay, Photo, ProgramDay, SetLog, Settings, WeighIn, Workout } from './types';
import { DEFAULT_PROGRAM } from './data/program';

export class MuscuDB extends Dexie {
  settings!: Table<Settings, string>;
  program!: Table<ProgramDay, string>;
  workouts!: Table<Workout, number>;
  sets!: Table<SetLog, number>;
  notes!: Table<Note, string>;
  weighins!: Table<WeighIn, string>;
  checkins!: Table<Checkin, string>;
  nutrition!: Table<NutritionDay, string>;
  photos!: Table<Photo, number>;

  constructor(name = 'muscu') {
    super(name);
    this.version(1).stores({
      settings: 'id',
      program: 'id, order',
      workouts: '++id, startedAt, endedAt, dayId',
      sets: '++id, workoutId, exId, at, [exId+workoutId]',
      notes: 'exId',
      weighins: 'date',
      checkins: 'date',
      nutrition: 'date',
      photos: '++id, date, pose',
    });
  }
}

export const db = new MuscuDB();

export const DEFAULT_SETTINGS: Settings = {
  id: 'main',
  profile: null,
  startDate: null,
  rotationIndex: 0,
  kcalTarget: 2400,
  proteinTarget: 150,
  stepsTarget: 8000,
  incrementOverrides: {},
  lastBackup: null,
  deloadUntil: null,
};

export async function ensureSeed(d: MuscuDB = db) {
  await d.transaction('rw', d.settings, d.program, async () => {
    if (!(await d.settings.get('main'))) await d.settings.put(DEFAULT_SETTINGS);
    if ((await d.program.count()) === 0) await d.program.bulkPut(DEFAULT_PROGRAM);
  });
}

export async function getSettings(d: MuscuDB = db): Promise<Settings> {
  return (await d.settings.get('main')) ?? DEFAULT_SETTINGS;
}

export async function patchSettings(p: Partial<Settings>, d: MuscuDB = db) {
  const s = await getSettings(d);
  await d.settings.put({ ...s, ...p, id: 'main' });
}

export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* rien */ }
}

// ---------- Export / import ----------
const TABLES = ['settings', 'program', 'workouts', 'sets', 'notes', 'weighins', 'checkins', 'nutrition', 'photos'] as const;

export async function exportAll(d: MuscuDB = db): Promise<string> {
  const out: Record<string, unknown> = { app: 'appli-muscu', version: 1, exportedAt: new Date().toISOString() };
  for (const t of TABLES) out[t] = await d.table(t).toArray();
  return JSON.stringify(out);
}

export async function importAll(json: string, d: MuscuDB = db) {
  const data = JSON.parse(json);
  if (data?.app !== 'appli-muscu') throw new Error("Ce fichier n'est pas une sauvegarde de l'app.");
  await d.transaction('rw', TABLES.map(t => d.table(t)), async () => {
    for (const t of TABLES) {
      await d.table(t).clear();
      if (Array.isArray(data[t])) await d.table(t).bulkPut(data[t]);
    }
  });
}

export async function wipeAll(d: MuscuDB = db) {
  await d.transaction('rw', TABLES.map(t => d.table(t)), async () => {
    for (const t of TABLES) await d.table(t).clear();
  });
}
