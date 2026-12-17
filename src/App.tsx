import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ensureSeed, getSettings, requestPersistence } from './db';
import { activeWorkout } from './logic/workout';
import { Onboarding } from './screens/Onboarding';
import { TodayScreen } from './screens/TodayScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { NutritionScreen } from './screens/NutritionScreen';
import { SettingsScreen, doExport } from './screens/SettingsScreen';
import { CheckinScreen } from './screens/CheckinScreen';
import { ToastHost } from './components/ui';
import { TimerBar } from './components/TimerBar';

type Tab = 'today' | 'progress' | 'nutrition' | 'settings';
type View = { kind: 'tabs' } | { kind: 'workout'; id: number } | { kind: 'summary'; id: number } | { kind: 'checkin' };

const TABS: { id: Tab; label: string; ic: string }[] = [
  { id: 'today', label: "Aujourd'hui", ic: '🏋️' },
  { id: 'progress', label: 'Progrès', ic: '📈' },
  { id: 'nutrition', label: 'Nutrition', ic: '🥩' },
  { id: 'settings', label: 'Réglages', ic: '⚙️' },
];

export function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>('today');
  const [view, setView] = useState<View>({ kind: 'tabs' });
  const settings = useLiveQuery(() => getSettings());

  useEffect(() => {
    (async () => {
      await ensureSeed();
      requestPersistence();
      const w = await activeWorkout();
      if (w?.id) setView({ kind: 'workout', id: w.id }); // reprise après fermeture
      setReady(true);
    })();
  }, []);

  if (!ready || !settings) return null;
  if (!settings.profile) return <><Onboarding /><ToastHost /></>;

  if (view.kind === 'workout') {
    return <><WorkoutScreen workoutId={view.id} onFinished={id => setView(id > 0 ? { kind: 'summary', id } : { kind: 'tabs' })} /><ToastHost /></>;
  }
  if (view.kind === 'summary') {
    return <SummaryScreen workoutId={view.id} onClose={() => { setTab('today'); setView({ kind: 'tabs' }); }} />;
  }

  return (
    <div className="app">
      <div className="page">
        {view.kind === 'checkin' ? <CheckinScreen onDone={() => setView({ kind: 'tabs' })} />
          : tab === 'today' ? <TodayScreen onStart={id => setView({ kind: 'workout', id })} onCheckin={() => setView({ kind: 'checkin' })} onBackup={doExport} />
          : tab === 'progress' ? <ProgressScreen />
          : tab === 'nutrition' ? <NutritionScreen />
          : <SettingsScreen />}
      </div>
      <nav className="tabs">
        {TABS.map(t => (
          <button key={t.id} className={tab === t.id && view.kind === 'tabs' ? 'on' : ''} onClick={() => { setTab(t.id); setView({ kind: 'tabs' }); }}>
            <span className="ic">{t.ic}</span>{t.label}
          </button>
        ))}
      </nav>
      <TimerBar />
      <ToastHost />
    </div>
  );
}
