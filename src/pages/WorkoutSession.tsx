import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useUserId } from '../lib/auth';
import { exerciseNames, lastSetsFor, routine, saveWorkout, type SessionExercise } from '../lib/db';
import { readLS, writeLS } from '../lib/store';
import { Bar, Button, ErrorBox, Header, Spinner, haptic, toast } from '../components/ui';

type Session = { name: string; routineId: string | null; startedAt: number; exercises: (SessionExercise & { hint?: string })[] };
const KEY = 'al:session';
export const activeSession = () => readLS<Session | null>(KEY, null);
const clearSession = () => localStorage.removeItem(KEY);

export default function WorkoutSession() {
  const userId = useUserId();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const routineId = sp.get('rutin');
  const [s, setS] = useState<Session | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [newEx, setNewEx] = useState('');

  useEffect(() => {
    exerciseNames().then(setNames).catch(() => {});
    const existing = activeSession();
    const resume = existing && (routineId ? existing.routineId === routineId : sp.get('fritt') ? !existing.routineId : true);
    if (resume) { setS(existing); return; }
    if (existing && !confirm(`Du har ett pågående pass (${existing.name}). Starta ett nytt och slänga det?`)) { setS(existing); return; }
    if (!routineId) { setS({ name: 'Fritt pass', routineId: null, startedAt: Date.now(), exercises: [] }); return; }
    (async () => {
      try {
        const r = await routine(routineId);
        const exercises = await Promise.all(r.workout_routine_exercises.map(async (e) => {
          const last = await lastSetsFor(e.name).catch(() => []);
          const n = Math.max(1, e.default_sets || 3);
          const sets = Array.from({ length: n }, (_, i) => ({
            reps: last[i]?.reps ?? last.at(-1)?.reps ?? e.default_reps ?? null,
            weight: last[i]?.weight_kg != null ? Number(last[i].weight_kg) : last.at(-1)?.weight_kg != null ? Number(last.at(-1)!.weight_kg) : e.default_weight_kg != null ? Number(e.default_weight_kg) : null,
            done: false,
          }));
          const hint = last.length ? `Förra: ${last.map((x) => `${x.reps ?? '–'}×${x.weight_kg ?? 0}`).join(', ')}` : undefined;
          return { name: e.name, sets, hint };
        }));
        setS({ name: r.name, routineId, startedAt: Date.now(), exercises });
      } catch (e) { setErr(e); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routineId]);

  useEffect(() => { if (s) writeLS(KEY, s); }, [s]);

  if (!s) return <div><Header title="Pass" back="/gym" /><div className="px-5"><ErrorBox error={err} />{!err && <Spinner label="Förbereder pass…" />}</div></div>;

  const update = (fn: (x: Session) => void) => setS((prev) => { const c = structuredClone(prev!); fn(c); return c; });
  const doneCount = s.exercises.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
  const total = s.exercises.reduce((a, e) => a + e.sets.length, 0);

  async function finish() {
    setSaving(true); setErr(null);
    try {
      const mins = Math.max(1, Math.round((Date.now() - s!.startedAt) / 60000));
      const id = await saveWorkout(userId, { name: s!.name, durationMin: mins, exercises: s!.exercises });
      clearSession();
      toast('Pass sparat 💪', `${doneCount} set · ${mins} min`);
      nav(`/gym/${id}`, { replace: true });
    } catch (e) { setErr(e); setSaving(false); }
  }

  function addExercise() {
    const n = newEx.trim(); if (!n) return;
    update((x) => { x.exercises.push({ name: n, sets: [{ reps: null, weight: null, done: false }, { reps: null, weight: null, done: false }, { reps: null, weight: null, done: false }] }); });
    setNewEx('');
    lastSetsFor(n).then((last) => { if (!last.length) return; update((x) => { const e = x.exercises.find((y) => y.name === n); if (e) { e.hint = `Förra: ${last.map((l) => `${l.reps ?? '–'}×${l.weight_kg ?? 0}`).join(', ')}`; e.sets = e.sets.map((st, i) => ({ ...st, reps: last[i]?.reps ?? last.at(-1)!.reps, weight: Number(last[i]?.weight_kg ?? last.at(-1)!.weight_kg) || null })); } }); }).catch(() => {});
  }

  const numIn = 'num bg-card2 border border-line rounded-xl h-12 w-full text-center text-lg font-medium outline-none focus:border-accent/60 transition-colors';
  return (
    <div className="pb-40">
      <Header title={<input className="bg-transparent outline-none w-full" value={s.name} onChange={(e) => update((x) => { x.name = e.target.value; })} />} back="/gym"
        right={<span className="num text-sm font-semibold text-accent bg-accent/10 rounded-full px-3 py-1">{doneCount}/{total}</span>} />
      <div className="px-5 -mt-1 mb-3"><Bar value={doneCount} max={total} color="var(--color-accent)" h="h-1.5" /></div>
      <div className="px-5 flex flex-col gap-4">
        {s.exercises.map((ex, ei) => (
          <section key={ei} className={`card rounded-[26px] p-4 transition-shadow ${ex.sets.length && ex.sets.every((x) => x.done) ? 'glow-accent' : ''}`}>
            <div className="flex items-center gap-2">
              <input className="flex-1 bg-transparent font-semibold text-[17px] outline-none" value={ex.name} onChange={(e) => update((x) => { x.exercises[ei].name = e.target.value; })} />
              <button className="h-10 w-10 text-muted" aria-label="Ta bort övning" onClick={() => confirm(`Ta bort ${ex.name}?`) && update((x) => { x.exercises.splice(ei, 1); })}>✕</button>
            </div>
            {ex.hint && <div className="text-xs text-muted num mt-0.5">{ex.hint}</div>}
            <div className="grid grid-cols-[28px_1fr_1fr_52px] gap-2 mt-3 text-[11px] font-semibold uppercase tracking-[.08em] text-muted"><span className="text-center">Set</span><span className="text-center">Reps</span><span className="text-center">Kg</span><span /></div>
            {ex.sets.map((st, si) => (
              <div key={si} className="grid grid-cols-[28px_1fr_1fr_52px] gap-2 items-center mt-2">
                <span className={`num text-center text-sm font-semibold ${st.done ? 'text-accent' : 'text-muted'}`}>{si + 1}</span>
                <input className={numIn} inputMode="numeric" value={st.reps ?? ''} placeholder="–" onFocus={(e) => e.target.select()} onChange={(e) => update((x) => { x.exercises[ei].sets[si].reps = e.target.value === '' ? null : Math.round(Number(e.target.value)) || 0; })} />
                <input className={numIn} inputMode="decimal" value={st.weight ?? ''} placeholder="–" onFocus={(e) => e.target.select()} onChange={(e) => update((x) => { const v = e.target.value.replace(',', '.'); x.exercises[ei].sets[si].weight = v === '' ? null : Number(v) || 0; })} />
                <button aria-label="Klart set" onClick={() => { haptic(st.done ? 6 : [12, 30, 12]); update((x) => { x.exercises[ei].sets[si].done = !st.done; }); }}
                  className={`press h-12 rounded-xl grid place-items-center border transition-colors ${st.done ? 'btn-primary border-transparent' : 'border-line text-muted bg-card2'}`}>
                  <svg key={String(st.done)} className={st.done ? 'pop' : ''} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={st.done ? 3 : 2} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </button>
              </div>
            ))}
            <div className="flex gap-2 mt-3">
              <button className="press h-10 px-3 rounded-xl text-sm text-accent font-medium bg-accent/10" onClick={() => update((x) => { const last = x.exercises[ei].sets.at(-1); x.exercises[ei].sets.push({ reps: last?.reps ?? null, weight: last?.weight ?? null, done: false }); })}>+ Set</button>
              {ex.sets.length > 1 && <button className="press h-10 px-3 rounded-xl text-sm text-muted" onClick={() => update((x) => { x.exercises[ei].sets.pop(); })}>− Set</button>}
            </div>
          </section>
        ))}

        <div className="flex gap-2">
          <input className="field flex-1" list="ex-names" placeholder="Lägg till övning" value={newEx} onChange={(e) => setNewEx(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addExercise()} />
          <Button variant="soft" onClick={addExercise} disabled={!newEx.trim()}>Lägg till</Button>
          <datalist id="ex-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <ErrorBox error={err} />
        <button className="text-sm text-danger h-11" onClick={() => { if (confirm('Avbryta passet utan att spara?')) { clearSession(); nav('/gym', { replace: true }); } }}>Avbryt pass</button>
      </div>
      <div className="fixed bottom-0 inset-x-0 mx-auto max-w-[430px] px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 bg-gradient-to-t from-bg via-bg to-transparent">
        <Button full className="min-h-14" onClick={finish} disabled={saving || !s.exercises.length}>{saving ? 'Sparar…' : `Avsluta och spara${doneCount ? ` (${doneCount} set)` : ''}`}</Button>
      </div>
    </div>
  );
}
