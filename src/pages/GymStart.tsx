import { Link, useNavigate } from 'react-router-dom';
import { routines } from '../lib/db';
import { Card, ErrorBox, Header, Spinner, useLoad } from '../components/ui';

export default function GymStart() {
  const nav = useNavigate();
  const rs = useLoad(() => routines(), []);
  return (
    <div>
      <Header title="Starta pass" back={() => nav(-1)} />
      <div className="px-5 flex flex-col gap-3">
        <Link to="/gym/pass?fritt=1" className="press block"><Card className="p-5"><div className="font-semibold">Fritt pass</div><div className="text-sm text-muted">Lägg till övningar medan du kör</div></Card></Link>
        <div className="text-sm text-muted mt-2">Från rutin</div>
        <ErrorBox error={rs.error} />
        {rs.loading && <Spinner />}
        {rs.data?.map((r) => (
          <Link key={r.id} to={`/gym/pass?rutin=${r.id}`} className="press block"><Card className="p-5">
            <div className="font-semibold">{r.name}</div>
            <div className="text-sm text-muted">{r.workout_routine_exercises.length} övningar · {r.workout_routine_exercises.map((e) => e.name).join(', ')}</div>
          </Card></Link>
        ))}
        <Link to="/gym/rutin/ny" className="press h-14 rounded-2xl border border-dashed border-accent/30 text-accent font-medium grid place-items-center">+ Skapa rutin</Link>
      </div>
    </div>
  );
}
