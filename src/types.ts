export type Muscle =
  | 'pecs' | 'epaules' | 'dos' | 'biceps' | 'triceps' | 'abdos'
  | 'quadriceps' | 'ischios' | 'fessiers' | 'mollets';

export type Equipment = 'barre' | 'halteres' | 'rack' | 'banc' | 'poulie' | 'machine' | 'barre_traction' | 'poids_du_corps';

export interface ExerciseDef {
  id: string;
  name: string;
  muscles: Muscle[];          // le premier est le muscle principal
  equipment: Equipment[];     // tout ce qui est nécessaire
  setup: string;
  cues: string[];             // 3 consignes clés
  errors: string[];           // 2 erreurs classiques
  alts: string[];             // remplaçants (ids)
  increment: number;          // palier de charge en kg (0 = poids du corps)
  unit?: 'reps' | 'sec';      // par défaut reps
  bodyweight?: boolean;       // charge = lest éventuel
}

export interface PlanItem {
  exId: string;
  sets: number;
  repMin: number;
  repMax: number;
  rest: number; // secondes
}

export interface ProgramDay {
  id: string;        // 'A'..'E'
  name: string;
  optional?: boolean;
  order: number;
  items: PlanItem[];
}

export interface Profile {
  age: number;
  heightCm: number;
  weightKg: number;
  waistCm: number;
  sex: 'h' | 'f';
  sessionsPerWeek: number;
  equipment: Equipment[];
  checkinDay: number; // 0 = dimanche … 6 = samedi
}

export interface Settings {
  id: 'main';
  profile: Profile | null;
  startDate: string | null;       // ISO, début du programme
  rotationIndex: number;          // index dans les séances non facultatives
  kcalTarget: number;
  proteinTarget: number;
  stepsTarget: number;
  incrementOverrides: Record<string, number>;
  lastBackup: string | null;
  deloadUntil: string | null;     // semaine allégée jusqu'à cette date
  deloadDismissedAt?: string | null;
}

export interface WorkoutItem extends PlanItem {
  targetWeight: number | null;
  targetReps: number;
  advice: string;
  warning?: string;
  replacedFrom?: string;
}

export interface Workout {
  id?: number;
  dayId: string;
  dayName: string;
  startedAt: string;
  endedAt: string | null;
  short: boolean;
  items: WorkoutItem[];
  current: number;
  rir: Record<string, number | null>; // exId -> reps en réserve déclarées
  pain: string[];                     // exIds signalés douloureux
}

export interface SetLog {
  id?: number;
  workoutId: number;
  exId: string;
  idx: number;
  weight: number | null;
  reps: number;
  at: string;
}

export interface Note { exId: string; text: string; }

export interface WeighIn { date: string; kg: number; }       // date YYYY-MM-DD

export interface Checkin {
  date: string;      // YYYY-MM-DD
  waist: number | null;
  energy: number;    // 1-5
  sleep: number;     // 1-5
  advice: string;
}

export interface NutritionDay {
  date: string;
  protein: number;
  creatine: boolean;
  steps: number | null;
}

export interface Photo {
  id?: number;
  date: string;
  pose: 'face' | 'profil' | 'dos';
  dataUrl: string;
}
