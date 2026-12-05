import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { routines, volume, workouts, type Workout } from '../lib/db';
import { dayLabel, shortDate } from '../lib/date';
import { Button, Card, Empty, ErrorBox, Header, SectionTitle, Spinner, Val, useLoad } from '../components/ui';
import { activeSession } from './WorkoutSession';

export default function Gym() {
  const data = useLoad(async () => { const [rs, ws] = await Promise.all([routines(), workouts(400)]); return { rs, ws }; }, []);
  const prs = useMemo(() => personalRecords(data.data?.ws ?? []), [data.data]);
  const [allPrs, setAllPrs] = useState(false);
  const active = activeSession();
  return (
    <div>
      <Header title="Gym" />
      <div className="px-5 flex flex-col gap-3 stagger">
        <ErrorBox error={data.error} />
        {active && (
          <Link to={`/gym/pass${active.routineId ? `?rutin=${active.routineId}` : ''}`}>
            <Card className="p-4 glow-accent flex items-center gap-3"><span className="h-2.5 w-2.5 rounded-full bg-accent animate-pulse" /><span className="flex-1 font-medium">Pågående pass: {active.name}</span><span className="text-accent font-semibold">Fortsätt ›</span></Card>
          </Link>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Link to="/gym/start" className="block"><Button full>Starta pass</Button></Link>
          <Link to="/gym/rutin/ny" className="block"><Button full variant="soft">Ny rutin</Button></Link>
        </div>

        <SectionTitle>Rutiner</SectionTitle>
        {data.loading && !data.data && <Spinner />}
        {data.data?.rs.map((r) => (
          <Card key={r.id} className="p-4 flex items-center gap-3">
            <Link to={`/gym/rutin/${r.id}`} className="flex-1 min-w-0">
              <div className="font-semibold truncate">{r.name}</div>
              <div className="text-sm text-muted truncate">{r.workout_routine_exercises.map((e) => e.name).join(' · ') || 'Inga övningar'}</div>
            </Link>
            <Link to={`/gym/pass?rutin=${r.id}`} className="press h-11 px-4 rounded-xl btn-primary grid place-items-center font-semibold shrink-0">▶ Kör</Link>
          </Card>
        ))}
        {data.data && !data.data.rs.length && <Empty>Inga rutiner än. Skapa en, t.ex. ”Push”, ”Pull”, ”Ben”.</Empty>}

        <SectionTitle>Senaste passen</SectionTitle>
        {data.data?.ws.slice(0, 30).map((w) => (
          <Link key={w.id} to={`/gym/${w.id}`} className="press block">
            <Card className="p-4 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{w.name || 'Pass'}</div>
                <div className="text-sm text-muted truncate">{dayLabel(w.entry_date)} · {w.workout_exercises.length} övningar{w.duration_min ? ` · ${w.duration_min} min` : ''}</div>
              </div>
              <div className="text-right shrink-0"><Val v={Math.round(volume(w)).toLocaleString('sv-SE')} unit="kg" className="font-semibold" /><div className="text-xs text-muted">volym</div></div>
            </Card>
          </Link>
        ))}
        {data.data && !data.data.ws.length && <Empty>Inga pass loggade än.</Empty>}

        {prs.length > 0 && <>
          <SectionTitle right={prs.length > 8 ? <button className="press text-sm text-steel h-9 px-2" onClick={() => setAllPrs(!allPrs)}>{allPrs ? 'Visa färre' : `Visa alla (${prs.length})`}</button> : undefined}>Personliga rekord</SectionTitle>
          <Card className="divide-y divide-white/[.05] overflow-hidden">
            {(allPrs ? prs : prs.slice(0, 8)).map((p) => (
              <div key={p.name} className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 min-h-14">
                <div className="min-w-0"><div className="font-medium truncate">{p.name}</div><div className="text-xs text-muted">{shortDate(p.date)}{p.reps ? ` · ${p.reps} reps` : ''}</div></div>
                <Val v={p.kg.toLocaleString('sv-SE')} unit="kg" className="text-right text-[17px] font-medium" />
              </div>
            ))}
          </Card>
        </>}
      </div>
    </div>
  );
}

/** Heaviest set per exercise (case-insensitive name), most recently set PRs first. */
function personalRecords(ws: Workout[]) {
  const best = new Map<string, { name: string; kg: number; reps: number | null; date: string }>();
  for (const w of ws) for (const e of w.workout_exercises) for (const st of e.workout_sets) {
    const kg = Number(st.weight_kg);
    if (!kg || kg <= 0) continue;
    const k = e.name.trim().toLowerCase();
    const cur = best.get(k);
    if (!cur || kg > cur.kg || (kg === cur.kg && (st.reps ?? 0) > (cur.reps ?? 0))) best.set(k, { name: e.name.trim(), kg, reps: st.reps, date: w.entry_date });
  }
  return [...best.values()].sort((a, b) => b.date.localeCompare(a.date));
}
