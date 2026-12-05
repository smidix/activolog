import { Link, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { useUserId } from '../lib/auth';
import { deleteMeal, ingredientMacros, mealsForDay, saveMeal, type Meal } from '../lib/db';
import { addDays, dayLabel, isoDate } from '../lib/date';
import { fmtK, per100FromRow, sum } from '../lib/nutrition';
import { goals } from '../lib/store';
import { Empty, ErrorBox, Header, Spinner, toast, useLoad } from '../components/ui';
import { DaySummary } from '../components/DaySummary';
import { MealCard } from '../components/MealCard';

export default function Mat() {
  const userId = useUserId();
  const [sp, setSp] = useSearchParams();
  const day = sp.get('d') || isoDate();
  const setDay = (d: string) => setSp(d === isoDate() ? {} : { d }, { replace: true });
  const meals = useLoad(() => mealsForDay(day), [day]);
  const [err, setErr] = useState<unknown>(null);
  const g = goals.get();
  const t = sum((meals.data ?? []).flatMap((m) => m.meal_ingredients.map(ingredientMacros)));

  async function relog(m: Meal) {
    try {
      const items = m.meal_ingredients.flatMap((i) => { const p = per100FromRow(i); return p ? [{ food: { key: `hist:${i.name}`, name: i.name, source: 'history' as const, per100: p, unit: 'g' as const }, grams: Number(i.grams) }] : []; });
      await saveMeal(userId, { name: m.name || 'Måltid', items });
      toast('Loggad igen', `${m.name || 'Måltid'} · ${fmtK(items.reduce((a, x) => a + (x.food.per100.kcal * x.grams) / 100, 0))} kcal`);
      setDay(isoDate()); meals.reload();
    } catch (e) { setErr(e); }
  }

  return (
    <div>
      <Header title="Mat" />
      <div className="px-5 flex items-center gap-2">
        <button onClick={() => setDay(addDays(day, -1))} className="press h-11 w-11 rounded-full card text-steel text-xl grid place-items-center" aria-label="Föregående dag">‹</button>
        <div className="flex-1 text-center font-semibold">{dayLabel(day)}</div>
        <button onClick={() => setDay(addDays(day, 1))} disabled={day >= isoDate()} className="press h-11 w-11 rounded-full card text-steel text-xl grid place-items-center disabled:opacity-30" aria-label="Nästa dag">›</button>
      </div>
      <div className="px-5 mt-4"><DaySummary t={t} g={g} /></div>
      <div className="px-5 mt-5 flex flex-col gap-3 stagger">
        <ErrorBox error={meals.error || err} />
        {meals.loading && !meals.data && <Spinner />}
        {meals.data?.map((m) => <MealCard key={m.id} meal={m} onDelete={async () => { await deleteMeal(m.id).catch(setErr); meals.reload(); }} onRelog={() => relog(m)} />)}
        {meals.data && !meals.data.length && <Empty>Inget loggat {day === isoDate() ? 'idag' : 'den här dagen'}.</Empty>}
        <Link to={`/mat/ny?d=${day}`} className="press h-14 rounded-2xl border border-dashed border-accent/30 text-accent font-medium grid place-items-center active:bg-accent/5">+ Lägg till mat</Link>
      </div>
    </div>
  );
}
