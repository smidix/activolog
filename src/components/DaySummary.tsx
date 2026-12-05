import { fmtG, fmtK, type Macros } from '../lib/nutrition';
import type { Goals } from '../lib/store';
import { Bar, Card, Ring, useCountUp } from './ui';

/** Hero card: kcal ring + protein/carb/fat bars. Numbers count up on change. */
export function DaySummary({ t, g }: { t: Macros; g: Goals }) {
  const kcal = useCountUp(t.kcal);
  const prot = useCountUp(t.protein);
  const left = g.kcal - t.kcal;
  const proteinHit = g.protein > 0 && t.protein >= g.protein;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-5">
        <Ring value={t.kcal} max={g.kcal} size={136} stroke={13} color="var(--color-kcal)">
          <div>
            <div className="num text-[32px] font-semibold leading-none">{fmtK(kcal)}</div>
            <div className="text-[11px] text-muted mt-1 font-medium">av {fmtK(g.kcal)} kcal</div>
          </div>
        </Ring>
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          <div>
            <div className="text-[13px] text-muted">{left >= 0 ? 'Kvar idag' : 'Över målet'}</div>
            <div className={`num text-[22px] font-semibold leading-tight ${left >= 0 ? '' : 'text-danger'}`}>{fmtK(Math.abs(left))}<span className="unit">kcal</span></div>
          </div>
          <MacroLine label="Protein" v={prot} max={g.protein} color="var(--color-accent)" done={proteinHit} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-4">
        <Mini label="Kolh." v={t.carbs} color="var(--color-carb)" />
        <Mini label="Fett" v={t.fat} color="var(--color-fat)" />
        <Mini label="Socker" v={t.sugar} color="var(--color-muted)" />
      </div>
    </Card>
  );
}

function MacroLine({ label, v, max, color, done }: { label: string; v: number; max: number; color: string; done?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[13px] text-muted">{label}{done && <span className="ml-1.5 text-accent pop inline-block">✓</span>}</span>
        <span className="num text-[15px]"><span className="font-semibold" style={{ color }}>{fmtG(v)}</span><span className="text-muted"> / {max}</span><span className="unit">g</span></span>
      </div>
      <Bar value={v} max={max} color={color} h="h-2" />
    </div>
  );
}

function Mini({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div className="rounded-2xl bg-white/[.03] border border-white/[.05] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[12px] text-muted"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}</div>
      <div className="num text-[17px] font-medium mt-0.5">{fmtG(v)}<span className="unit">g</span></div>
    </div>
  );
}
