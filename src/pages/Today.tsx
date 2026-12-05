import { Link } from 'react-router-dom';
import { ingredientMacros, mealsForDay, measurements, routines, workouts } from '../lib/db';
import { isoDate, relDays } from '../lib/date';
import { mergeDays, weightSeries, weightStats } from '../lib/body';
import { round1, sum } from '../lib/nutrition';
import { goals } from '../lib/store';
import { Card, ErrorBox, SectionTitle, Spinner, Val, useLoad } from '../components/ui';
import { MealCard } from '../components/MealCard';
import { DaySummary } from '../components/DaySummary';

export default function Today() {
  const today = isoDate();
  const data = useLoad(async () => {
    const [meals, ms, ws, rs] = await Promise.all([mealsForDay(today), measurements(), workouts(10), routines()]);
    return { meals, ms, ws, rs };
  }, [today]);
  const g = goals.get();
  const d = data.data;
  const t = sum((d?.meals ?? []).flatMap((m) => m.meal_ingredients.map(ingredientMacros)));
  // Same sanity filter + one-weight-per-day logic as Kropp (lib/body.ts).
  const wst = weightStats(weightSeries(mergeDays(d?.ms ?? [])));
  const latest = wst.latest ? { entry_date: wst.latest.date, weight_kg: wst.latest.kg } : undefined;
  const weekAgo = wst.weekAgo ? { entry_date: wst.weekAgo.date, weight_kg: wst.weekAgo.kg } : undefined;
  const lastW = d?.ws[0];
  // Next routine: the one whose name was least recently used as a workout name.
  const nextRoutine = d?.rs.length ? [...d.rs].sort((a, b) => {
    const la = d.ws.find((w) => w.name === a.name)?.entry_date ?? '0';
    const lb = d.ws.find((w) => w.name === b.name)?.entry_date ?? '0';
    return la.localeCompare(lb);
  })[0] : null;
  const weekStart = (() => { const n = new Date(); const dow = (n.getDay() + 6) % 7; n.setDate(n.getDate() - dow); return isoDate(n); })();
  const weekCount = (d?.ws ?? []).filter((w) => w.entry_date >= weekStart).length;

  return (
    <div>
      <header className="pt-safe px-5 pb-2 flex items-center">
        <div className="flex-1">
          <div className="text-muted text-[13px] capitalize">{new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</div>
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">{greeting()}</h1>
        </div>
        <Link to="/installningar" aria-label="Inställningar" className="press h-11 w-11 grid place-items-center rounded-full card text-steel">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" strokeLinecap="round" /></svg>
        </Link>
      </header>
      <div className="px-5 flex flex-col gap-3 mt-2 stagger">
        <ErrorBox error={data.error} />
        {data.loading && !d && <Spinner />}
        <Link to="/mat" className="block press"><DaySummary t={t} g={g} /></Link>

        <div className="grid grid-cols-2 gap-3">
          <Link to="/kropp" className="press block"><Card className="p-4 h-full">
            <Label color="var(--color-accent)">Vikt</Label>
            {latest ? <>
              <Val v={round1(Number(latest.weight_kg)).toLocaleString('sv-SE', { minimumFractionDigits: 1 })} unit="kg" className="block text-[26px] font-semibold mt-1.5 leading-none" />
              <div className="text-xs text-muted mt-2">{latest.entry_date === today ? <span className="text-accent">✓ vägd idag</span> : relDays(latest.entry_date)}{weekAgo ? <> · <span className={Number(latest.weight_kg) - Number(weekAgo.weight_kg) <= 0 ? 'text-accent' : 'text-kcal'}>{fmtDelta(Number(latest.weight_kg) - Number(weekAgo.weight_kg))}</span> / v</> : ''}</div>
            </> : <div className="text-sm mt-2">Ingen vikt än</div>}
          </Card></Link>
          <Link to={nextRoutine ? `/gym/pass?rutin=${nextRoutine.id}` : '/gym'} className="press block"><Card className="p-4 h-full">
            <Label color="var(--color-sky)">Gym</Label>
            {nextRoutine ? <div className="mt-1.5 font-semibold leading-tight text-[17px] truncate">{nextRoutine.name}</div> : <div className="mt-1.5 font-semibold">Skapa en rutin</div>}
            <div className="flex gap-1 mt-2" aria-label={`${weekCount} pass denna vecka`}>
              {Array.from({ length: Math.max(3, weekCount) }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < weekCount ? 'bg-sky' : 'bg-white/10'}`} />)}
            </div>
            <div className="text-xs text-muted mt-1.5">{weekCount} pass i veckan{lastW ? ` · senast ${relDays(lastW.entry_date)}` : ''}</div>
          </Card></Link>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <Quick to="/mat/ny" label="Mat" color="var(--color-kcal)" />
          <Quick to="/gym/start" label="Pass" color="var(--color-sky)" />
          <Quick to="/kropp?ny=1" label="Vikt" color="var(--color-accent)" />
        </div>

        {!!d?.meals.length && <>
          <SectionTitle>Dagens måltider</SectionTitle>
          {d.meals.map((m) => <MealCard key={m.id} meal={m} />)}
        </>}
      </div>
    </div>
  );
}

const fmtDelta = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(round1(n)).toLocaleString('sv-SE')} kg`;
function Quick({ to, label, color }: { to: string; label: string; color: string }) {
  return <Link to={to} className="press h-12 rounded-2xl card flex items-center justify-center gap-1.5 text-[15px] font-medium"><span className="text-lg leading-none" style={{ color }}>+</span>{label}</Link>;
}
function Label({ children, color }: { children: React.ReactNode; color: string }) {
  return <div className="flex items-center gap-1.5 text-[13px] text-muted font-medium"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{children}</div>;
}
function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 17 ? 'Hej' : 'God kväll';
}
