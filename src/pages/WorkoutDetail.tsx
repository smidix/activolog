import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useUserId } from '../lib/auth';
import { deleteWorkout, saveRoutine, volume, workout } from '../lib/db';
import { dayLabel } from '../lib/date';
import { Button, Card, ErrorBox, Header, Spinner, Val, useLoad } from '../components/ui';

export default function WorkoutDetail() {
  const { id } = useParams();
  const userId = useUserId();
  const nav = useNavigate();
  const w = useLoad(() => workout(id!), [id]);
  const [err, setErr] = useState<unknown>(null);
  const d = w.data;
  async function toRoutine() {
    if (!d) return;
    try {
      const rid = await saveRoutine(userId, { name: d.name || 'Rutin', notes: null, exercises: d.workout_exercises.map((e, i) => {
        const top = e.workout_sets.at(-1);
        return { name: e.name, position: i, default_sets: e.workout_sets.length || 3, default_reps: top?.reps ?? null, default_weight_kg: top?.weight_kg ?? null };
      }) });
      nav(`/gym/rutin/${rid}`);
    } catch (e) { setErr(e); }
  }
  return (
    <div>
      <Header title={d?.name || 'Pass'} back="/gym" />
      <div className="px-5 flex flex-col gap-3">
        <ErrorBox error={w.error || err} />
        {w.loading && <Spinner />}
        {d && <>
          <div className="grid grid-cols-3 gap-2">
            {[['Dag', <span key="d" className="text-[15px]">{dayLabel(d.entry_date)}</span>], ['Tid', d.duration_min ? <Val key="t" v={d.duration_min} unit="min" /> : '–'], ['Volym', <Val key="v" v={Math.round(volume(d)).toLocaleString('sv-SE')} unit="kg" />]].map(([l, v], i) => (
              <Card key={i} className="px-3 py-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-[.08em] text-muted">{l}</div><div className="mt-1 text-lg font-semibold truncate">{v}</div></Card>
            ))}
          </div>
          {d.note && <p className="text-sm">{d.note}</p>}
          {d.workout_exercises.map((e) => (
            <Card key={e.id} className="p-4">
              <div className="font-semibold">{e.name}</div>
              <div className="mt-2 flex flex-col gap-1">
                {e.workout_sets.map((s) => (
                  <div key={s.id} className="grid grid-cols-[3.5rem_1fr_1.5rem_1fr] items-baseline text-sm py-0.5">
                    <span className="text-muted">Set {s.set_number}</span>
                    <Val v={s.reps ?? '–'} unit="reps" className="text-right" />
                    <span className="text-muted text-center">×</span>
                    <Val v={Number(s.weight_kg ?? 0).toLocaleString('sv-SE')} unit="kg" className="text-right" />
                  </div>
                ))}
                {!e.workout_sets.length && <span className="text-sm text-muted">Inga set</span>}
              </div>
            </Card>
          ))}
          {!d.workout_exercises.length && <p className="text-muted text-sm">Inga övningar registrerade för det här passet.</p>}
          <div className="grid grid-cols-2 gap-3 mt-2">
            <Button variant="soft" onClick={toRoutine} disabled={!d.workout_exercises.length}>Gör till rutin</Button>
            <Button variant="danger" onClick={async () => { if (confirm('Ta bort passet?')) { await deleteWorkout(d.id).catch(setErr); nav('/gym', { replace: true }); } }}>Ta bort</Button>
          </div>
        </>}
      </div>
    </div>
  );
}
