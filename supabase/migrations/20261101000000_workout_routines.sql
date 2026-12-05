-- Activolog v1: reusable gym routines (additive, does not touch existing tables)
create table if not exists public.workout_routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_routine_exercises (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.workout_routines(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  position int not null default 0,
  default_sets int not null default 3,
  default_reps int,
  default_weight_kg numeric,
  created_at timestamptz not null default now()
);

create index if not exists workout_routines_user_idx on public.workout_routines(user_id);
create index if not exists workout_routine_exercises_routine_idx on public.workout_routine_exercises(routine_id, position);

alter table public.workout_routines enable row level security;
alter table public.workout_routine_exercises enable row level security;

drop policy if exists "Users manage own routines" on public.workout_routines;
create policy "Users manage own routines" on public.workout_routines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own routine exercises" on public.workout_routine_exercises;
create policy "Users manage own routine exercises" on public.workout_routine_exercises
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop trigger if exists workout_routines_touch_updated_at on public.workout_routines;
create trigger workout_routines_touch_updated_at before update on public.workout_routines
  for each row execute function public.touch_updated_at();

grant select, insert, update, delete on public.workout_routines to authenticated;
grant select, insert, update, delete on public.workout_routine_exercises to authenticated;
