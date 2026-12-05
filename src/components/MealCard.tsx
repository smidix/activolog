import { useState } from 'react';
import { ingredientMacros, type Meal } from '../lib/db';
import { fmtG, fmtK, sum } from '../lib/nutrition';
import { hhmm } from '../lib/date';
import { Card, Val, haptic } from './ui';
import { Lightbox, Thumb } from './Lightbox';

const SLOT_COLOR: Record<string, string> = { Frukost: 'var(--color-kcal)', Lunch: 'var(--color-accent)', Middag: 'var(--color-sky)', Mellanmål: 'var(--color-fat)' };

export function MealCard({ meal, onDelete, onRelog }: { meal: Meal; onDelete?: () => void; onRelog?: () => void }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(false);
  const t = sum(meal.meal_ingredients.map(ingredientMacros));
  const color = SLOT_COLOR[meal.name ?? ''] ?? 'var(--color-steel)';
  return (
    <Card className="overflow-hidden">
      <div role="button" tabIndex={0} aria-expanded={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(!open); } }} onClick={() => { haptic(6); setOpen(!open); }} className="w-full text-left pl-4 pr-4 py-4 flex items-center gap-3 active:bg-white/[.03] transition-colors cursor-pointer">
        <span className="self-stretch w-1 rounded-full shrink-0" style={{ background: color }} />
        {meal.photo_url && <span onClick={(e) => e.stopPropagation()} className="shrink-0"><Thumb src={meal.photo_url} alt={meal.name || 'måltid'} className="h-12 w-12 rounded-xl block" onClick={() => setView(true)} /></span>}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2"><span className="font-semibold truncate">{meal.name || 'Måltid'}</span><span className="text-xs text-muted num">{hhmm(meal.meal_time)}</span></div>
          <div className="text-sm text-muted truncate mt-0.5">{meal.meal_ingredients.map((i) => i.name).join(', ') || meal.note || 'Inga ingredienser'}</div>
        </div>
        <div className="text-right shrink-0 flex flex-col items-end">
          <Val v={fmtK(t.kcal)} unit="kcal" className="text-[17px] font-semibold" />
          <Val v={fmtG(t.protein)} unit="g P" className="text-sm text-accent" />
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={`text-muted shrink-0 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}><path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      {view && meal.photo_url && <Lightbox items={[{ src: meal.photo_url, title: meal.name || 'Måltid', sub: `${meal.entry_date} · ${hhmm(meal.meal_time)}` }]} index={0} onClose={() => setView(false)} />}
      {open && (
        <div className="px-4 pb-4 fade-in">
          {meal.photo_url && <Thumb src={meal.photo_url} alt={meal.name || 'måltid'} className="w-full aspect-[4/3] rounded-2xl mb-3 block" onClick={() => setView(true)} />}
          <div className="flex flex-col divide-y divide-white/[.05] border-t border-white/[.06]">
            {meal.meal_ingredients.map((i) => (
              <div key={i.id} className="grid grid-cols-[1fr_4.5rem_5.5rem] items-baseline gap-2 py-2.5 text-sm">
                <span className="truncate">{i.name}</span>
                <span className="text-right text-muted">{i.grams != null ? <Val v={fmtG(Number(i.grams))} unit="g" /> : '–'}</span>
                <Val v={fmtK(Number(i.kcal))} unit="kcal" className="text-right" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-1.5 mt-3">
            {([['P', t.protein, 'var(--color-accent)'], ['K', t.carbs, 'var(--color-carb)'], ['F', t.fat, 'var(--color-fat)'], ['Socker', t.sugar, 'var(--color-muted)']] as const).map(([l, v, c]) => (
              <div key={l} className="rounded-xl bg-white/[.03] py-1.5 text-center">
                <div className="text-[11px] text-muted">{l}</div>
                <Val v={fmtG(v)} unit="g" className="text-sm font-medium" />
                <div className="h-0.5 w-6 mx-auto mt-1 rounded-full" style={{ background: c }} />
              </div>
            ))}
          </div>
          {meal.note && <p className="text-sm text-muted mt-2">{meal.note}</p>}
          <div className="flex gap-2 mt-3">
            {onRelog && <button onClick={onRelog} className="press h-11 px-4 rounded-xl bg-accent/10 text-accent text-sm font-medium">↻ Logga igen idag</button>}
            {onDelete && <button onClick={() => confirm('Ta bort måltiden?') && onDelete()} className="press h-11 px-4 rounded-xl border border-line text-sm text-danger active:bg-card2">Ta bort</button>}
          </div>
        </div>
      )}
    </Card>
  );
}
