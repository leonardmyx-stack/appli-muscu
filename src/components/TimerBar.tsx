import { timer, useTimer } from '../logic/timer';
import { fmtRest } from '../logic/dates';

export function TimerBar() {
  const st = useTimer();
  const active = st.endAt != null || st.pausedLeft != null;
  if (st.finishedAt && !active) {
    return (
      <div className="flash" onClick={() => timer.dismiss()}>
        <div className="big">C'EST REPARTI</div>
        <p style={{ fontWeight: 600 }}>Touche pour fermer</p>
      </div>
    );
  }
  if (!active) return null;
  const left = timer.remaining();
  const paused = st.pausedLeft != null;
  const pct = st.total ? Math.min(100, (left / (st.total * 1000)) * 100) : 0;
  return (
    <div className={'timerbar' + (paused ? ' paused' : '')}>
      <div className="bar"><i style={{ width: pct + '%' }} /></div>
      <div className="row">
        <div style={{ flex: 1.4 }}>
          <div className="t">{fmtRest(Math.ceil(left / 1000))}</div>
          <div className="small mut">{paused ? 'En pause' : 'Repos'}</div>
        </div>
        <button className="btn" onClick={() => timer.add(-15)}>−15</button>
        <button className="btn" onClick={() => timer.add(15)}>+15</button>
        <button className={'btn ' + (paused ? 'warn' : '')} onClick={() => (paused ? timer.resume() : timer.pause())}>{paused ? '▶' : '❚❚'}</button>
        <button className="btn primary" onClick={() => timer.skip()}>Passer</button>
      </div>
    </div>
  );
}
