import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useUserId } from '../lib/auth';
import { deleteRoutine, exerciseNames, routine, saveRoutine, type RoutineExercise } from '../lib/db';
import { Button, ErrorBox, Header, Spinner } from '../components/ui';

const blank = (i: number): RoutineExercise => ({ name: '', position: i, default_sets: 3, default_reps: 10, default_weight_kg: null });

export default function RoutineEdit() {
  const { id } = useParams();
  const userId = useUserId();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [ex, setEx] = useState<RoutineExercise[]>([blank(0)]);
  const [loading, setLoading] = useState(!!id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    exerciseNames().then(setNames).catch(() => {});
    if (!id) return;
    routine(id).then((r) => { setName(r.name); setNotes(r.notes ?? ''); setEx(r.workout_routine_exercises.length ? r.workout_routine_exercises : [blank(0)]); }, setErr).finally(() => setLoading(false));
  }, [id]);

  const set = (i: number, patch: Partial<RoutineExercise>) => setEx(ex.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= ex.length) return; const c = [...ex]; [c[i], c[j]] = [c[j], c[i]]; setEx(c); };
  const n = (v: string) => (v === '' ? null : Number(v.replace(',', '.')) || 0);

  async function save(start = false) {
    if (!name.trim()) { setErr(new Error('Ge rutinen ett namn')); return; }
    setBusy(true); setErr(null);
    try {
      const rid = await saveRoutine(userId, { id, name: name.trim(), notes: notes.trim() || null, exercises: ex });
      nav(start ? `/gym/pass?rutin=${rid}` : '/gym', { replace: true });
    } catch (e) { setErr(e); setBusy(false); }
  }

  if (loading) return <div><Header title="Rutin" back="/gym" /><Spinner /></div>;
  const numIn = 'num bg-card2 border border-line rounded-xl h-11 w-full text-center outline-none focus:border-accent/60';
  return (
    <div className="pb-40">
      <Header title={id ? 'Redigera rutin' : 'Ny rutin'} back="/gym" />
      <div className="px-5 flex flex-col gap-3">
        <input className="field text-lg" placeholder="Namn, t.ex. Rygg och biceps" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!id} />
        <input className="field" placeholder="Anteckning (valfri)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <datalist id="r-ex-names">{names.map((x) => <option key={x} value={x} />)}</datalist>
        <div className="text-sm text-muted mt-2">Övningar</div>
        {ex.map((e, i) => (
          <div key={i} className="card rounded-[26px] p-4">
            <div className="flex gap-2 items-center">
              <input className="field flex-1" list="r-ex-names" placeholder={`Övning ${i + 1}`} value={e.name} onChange={(v) => set(i, { name: v.target.value })} />
              <div className="flex flex-col">
                <button className="h-6 w-9 text-muted" aria-label="Flytta upp" onClick={() => move(i, -1)}>▲</button>
                <button className="h-6 w-9 text-muted" aria-label="Flytta ner" onClick={() => move(i, 1)}>▼</button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-xs text-muted">
              <label className="flex flex-col gap-1">Set<input className={numIn} inputMode="numeric" value={e.default_sets ?? ''} onChange={(v) => set(i, { default_sets: Number(v.target.value) || 0 })} /></label>
              <label className="flex flex-col gap-1">Reps<input className={numIn} inputMode="numeric" value={e.default_reps ?? ''} onChange={(v) => set(i, { default_reps: n(v.target.value) })} /></label>
              <label className="flex flex-col gap-1">Kg<input className={numIn} inputMode="decimal" value={e.default_weight_kg ?? ''} onChange={(v) => set(i, { default_weight_kg: n(v.target.value) })} /></label>
            </div>
            {ex.length > 1 && <button className="text-sm text-muted mt-2 h-9" onClick={() => setEx(ex.filter((_, j) => j !== i))}>Ta bort övning</button>}
          </div>
        ))}
        <button className="press h-14 rounded-2xl border border-dashed border-accent/30 text-accent font-medium" onClick={() => setEx([...ex, blank(ex.length)])}>+ Övning</button>
        <ErrorBox error={err} />
        {id && <Button variant="danger" onClick={async () => { if (confirm('Ta bort rutinen? Loggade pass påverkas inte.')) { await deleteRoutine(id).catch(setErr); nav('/gym', { replace: true }); } }}>Ta bort rutin</Button>}
      </div>
      <div className="fixed bottom-0 inset-x-0 mx-auto max-w-[430px] px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 bg-gradient-to-t from-bg via-bg to-transparent grid grid-cols-2 gap-3">
        <Button variant="soft" onClick={() => save(false)} disabled={busy}>Spara</Button>
        <Button onClick={() => save(true)} disabled={busy}>Spara och kör</Button>
      </div>
    </div>
  );
}
