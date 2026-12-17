import { useEffect, useState, type ReactNode } from 'react';

export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function Stepper({ value, onChange, step, unit, min = 0, format }: {
  value: number; onChange: (v: number) => void; step: number; unit: string; min?: number; format?: (v: number) => string;
}) {
  return (
    <div className="stepper">
      <button aria-label="moins" onClick={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))}>−</button>
      <div className="val">
        {format && format(value) !== String(value)
          ? <div className="n" onClick={() => onChange(value)}>{format(value)}</div>
          : <input className="n" inputMode="decimal" value={value} onFocus={e => e.target.select()}
              onChange={e => { const v = Number(e.target.value.replace(',', '.')); if (!isNaN(v)) onChange(Math.max(min, v)); }} />}
        <div className="u">{unit}</div>
      </div>
      <button aria-label="plus" onClick={() => onChange(Math.round((value + step) * 100) / 100)}>+</button>
    </div>
  );
}

export function Scale({ value, onChange, n = 5 }: { value: number | null; onChange: (v: number) => void; n?: number }) {
  return (
    <div className="scale">
      {Array.from({ length: n }, (_, i) => i + 1).map(v => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{v}</button>
      ))}
    </div>
  );
}

let pushToast: (s: string) => void = () => {};
export function toast(s: string) { pushToast(s); }
export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    pushToast = s => { setMsg(s); clearTimeout(t); t = setTimeout(() => setMsg(null), 3200); };
  }, []);
  return msg ? <div className="toast" onClick={() => setMsg(null)}>{msg}</div> : null;
}

/** Petit graphique en ligne, SVG, sans dépendance */
export function LineChart({ points, unit, height = 150, color = 'var(--acc)' }: {
  points: { x: string; y: number }[]; unit: string; height?: number; color?: string;
}) {
  if (points.length < 2) return <p className="mut small">Pas encore assez de données pour une courbe.</p>;
  const W = 320, H = height, P = 26;
  const ys = points.map(p => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 1) { lo -= 0.5; hi += 0.5; }
  const X = (i: number) => P + (i / (points.length - 1)) * (W - P - 8);
  const Y = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 30);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Courbe, dernière valeur ${last.y} ${unit}`}>
      <line x1={P} x2={W - 8} y1={Y(hi)} y2={Y(hi)} stroke="var(--line)" />
      <line x1={P} x2={W - 8} y1={Y(lo)} y2={Y(lo)} stroke="var(--line)" />
      <text x={0} y={Y(hi) + 3}>{round1(hi)}</text>
      <text x={0} y={Y(lo) + 3}>{round1(lo)}</text>
      <path d={d} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => <circle key={i} cx={X(i)} cy={Y(p.y)} r={2.5} fill={color} />)}
      <text x={P} y={H - 4}>{shortDate(points[0].x)}</text>
      <text x={W - 8} y={H - 4} textAnchor="end">{shortDate(last.x)}</text>
    </svg>
  );
}
const round1 = (v: number) => Math.round(v * 10) / 10;
export function shortDate(s: string) {
  const d = new Date(s);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
