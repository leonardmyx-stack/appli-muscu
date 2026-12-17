import type { PlanItem, ProgramDay } from '../types';

const i = (exId: string, sets: number, repMin: number, repMax: number, rest: number): PlanItem =>
  ({ exId, sets, repMin, repMax, rest });

// Programme de départ. Il est copié dans la base au premier lancement, puis modifiable dans les réglages.
export const DEFAULT_PROGRAM: ProgramDay[] = [
  { id: 'A', name: 'Pecs, épaules, triceps', order: 0, items: [
    i('bench', 4, 6, 10, 150), i('incline_db', 3, 8, 12, 120), i('db_shoulder_press', 3, 8, 12, 120),
    i('lateral_raise', 3, 12, 20, 60), i('triceps_pushdown', 3, 10, 15, 75), i('cable_crunch', 3, 10, 15, 60),
  ] },
  { id: 'B', name: 'Dos, biceps', order: 1, items: [
    i('negative_pullup', 3, 3, 5, 120), i('lat_pulldown', 4, 8, 12, 120), i('seated_row', 3, 8, 12, 120),
    i('face_pull', 3, 12, 20, 60), i('db_curl', 3, 8, 12, 75), i('hammer_curl', 2, 10, 15, 75),
  ] },
  { id: 'C', name: 'Jambes (entretien), abdos', order: 2, items: [
    i('squat', 3, 6, 10, 150), i('rdl', 3, 8, 12, 150), i('leg_curl', 2, 10, 15, 90),
    i('calf_raise', 2, 10, 15, 60), i('knee_raise', 3, 8, 15, 75), i('plank', 3, 30, 60, 60),
  ] },
  { id: 'D', name: 'Haut du corps complet', order: 3, items: [
    i('incline_bar', 3, 6, 10, 150), i('db_row', 3, 8, 12, 120), i('neutral_pulldown', 3, 8, 12, 120),
    i('cable_fly', 3, 12, 15, 75), i('lateral_raise', 3, 12, 20, 60), i('cable_curl', 3, 10, 15, 60),
    i('overhead_ext', 3, 10, 15, 60),
  ] },
  { id: 'E', name: 'Facultative : épaules, bras, abdos', optional: true, order: 4, items: [
    i('machine_shoulder_press', 3, 8, 12, 120), i('lateral_raise', 3, 12, 20, 60), i('db_curl', 3, 10, 15, 75),
    i('triceps_pushdown', 3, 10, 15, 75), i('cable_crunch', 3, 10, 15, 60),
  ] },
];
