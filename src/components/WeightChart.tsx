import { useState } from 'react';
import { shortDate } from '../lib/date';

export function WeightChart({ points }: { points: { date: string; kg: number }[] }) {
  const [range, setRange] = useState<30 | 90 | 365 | 0>(90);
  const cutoff = range ? new Date(Date.now() - range * 86400000).toISOString().slice(0, 10) : '0';
  const pts = points.filter((p) => p.date >= cutoff);
  const W = 360, H = 170, P = { l: 34, r: 10, t: 12, b: 22 };
  const ranges = [[30, '30 d'], [90, '3 mån'], [365, '1 år'], [0, 'Allt']] as const;
  const header = (
    <div className="flex gap-1 mb-2">
      {ranges.map(([v, l]) => <button key={v} onClick={() => setRange(v)} className={`press h-8 px-3 rounded-full text-[13px] font-medium ${range === v ? 'bg-white/10 text-ink' : 'text-muted'}`}>{l}</button>)}
    </div>
  );
  if (pts.length < 2) return <div>{header}<div className="h-[170px] grid place-items-center text-muted text-sm">Logga minst två vägningar för att se kurvan.</div></div>;
  const t0 = new Date(pts[0].date).getTime(), t1 = new Date(pts.at(-1)!.date).getTime();
  const ks = pts.map((p) => p.kg);
  let lo = Math.min(...ks), hi = Math.max(...ks);
  if (hi - lo < 2) { const m = (hi + lo) / 2; lo = m - 1; hi = m + 1; }
  lo = Math.floor(lo - 0.3); hi = Math.ceil(hi + 0.3);
  const x = (d: string) => P.l + ((new Date(d).getTime() - t0) / Math.max(1, t1 - t0)) * (W - P.l - P.r);
  const y = (k: number) => P.t + (1 - (k - lo) / (hi - lo)) * (H - P.t - P.b);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ');
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <div>
      {header}
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        {ticks.map((k) => <g key={k}><line x1={P.l} x2={W - P.r} y1={y(k)} y2={y(k)} stroke="rgba(255,255,255,.06)" strokeDasharray="3 4" /><text x={P.l - 6} y={y(k) + 4} textAnchor="end" fontSize="10" fill="#8B929E" fontFamily="IBM Plex Mono">{Math.round(k * 10) / 10}</text></g>)}
        <path d={`${path} L${x(pts.at(-1)!.date)},${H - P.b} L${x(pts[0].date)},${H - P.b} Z`} fill="url(#wg)" />
        <path d={path} fill="none" stroke="url(#wl)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => <circle key={p.date + p.kg} cx={x(p.date)} cy={y(p.kg)} r="2.4" fill="#090B0F" stroke="#7CF0C8" strokeWidth="1.5" />)}
        <circle cx={x(pts.at(-1)!.date)} cy={y(pts.at(-1)!.kg)} r="5" fill="#5EE6B8" stroke="#090B0F" strokeWidth="2" />
        <text x={P.l} y={H - 5} fontSize="10" fill="#8B929E">{shortDate(pts[0].date)}</text>
        <text x={W - P.r} y={H - 5} fontSize="10" fill="#8B929E" textAnchor="end">{shortDate(pts.at(-1)!.date)}</text>
        <defs><linearGradient id="wg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5EE6B8" stopOpacity=".22" /><stop offset="1" stopColor="#5EE6B8" stopOpacity="0" /></linearGradient><linearGradient id="wl" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#6CB8FF" /><stop offset="1" stopColor="#7CF0C8" /></linearGradient></defs>
      </svg>
    </div>
  );
}
