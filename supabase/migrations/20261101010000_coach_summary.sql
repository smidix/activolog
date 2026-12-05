-- Activolog: coach-readable summary layer (read-only, additive).
-- SECURITY INVOKER => RLS still applies. For a signed-in user, p_user_id defaults to auth.uid()
-- and passing someone else's id returns nothing (RLS). A service-role / SQL-admin caller
-- (e.g. a service-role script) must pass p_user_id explicitly.

create or replace function public.coach_daily_summary(day date, p_user_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with uid as (select coalesce(p_user_id, auth.uid()) as id),
  meals as (
    select m.id, m.meal_time, m.name, m.note,
      coalesce(sum(i.kcal), 0) kcal, coalesce(sum(i.protein_g), 0) protein_g,
      coalesce(sum(i.carbs_g), 0) carbs_g, coalesce(sum(i.fat_g), 0) fat_g, coalesce(sum(i.sugar_g), 0) sugar_g,
      coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'grams', i.grams, 'kcal', i.kcal, 'protein_g', i.protein_g,
        'carbs_g', i.carbs_g, 'fat_g', i.fat_g, 'sugar_g', i.sugar_g) order by i.position) filter (where i.id is not null), '[]'::jsonb) items
    from meal_entries m left join meal_ingredients i on i.meal_id = m.id
    where m.user_id = (select id from uid) and m.entry_date = day
    group by m.id
  ),
  weight as (
    select weight_kg, waist_cm from measurement_entries
    where user_id = (select id from uid) and entry_date = day and weight_kg is not null
    order by created_at desc limit 1
  ),
  ex as (
    select e.workout_id, e.name, e.position,
      count(s.id) sets, coalesce(sum(coalesce(s.reps,0) * coalesce(s.weight_kg,0)), 0) volume_kg,
      coalesce(jsonb_agg(jsonb_build_object('set', s.set_number, 'reps', s.reps, 'weight_kg', s.weight_kg) order by s.set_number) filter (where s.id is not null), '[]'::jsonb) set_list
    from workout_exercises e left join workout_sets s on s.exercise_id = e.id
    where e.user_id = (select id from uid)
    group by e.id
  ),
  wo as (
    select w.id, w.name, w.type, w.duration_min, w.note,
      coalesce(sum(ex.volume_kg), 0) volume_kg,
      coalesce(jsonb_agg(jsonb_build_object('name', ex.name, 'sets', ex.sets, 'volume_kg', ex.volume_kg, 'set_list', ex.set_list) order by ex.position) filter (where ex.name is not null), '[]'::jsonb) exercises
    from workout_entries w left join ex on ex.workout_id = w.id
    where w.user_id = (select id from uid) and w.entry_date = day
    group by w.id
  )
  select jsonb_build_object(
    'date', day,
    'totals', jsonb_build_object(
      'kcal', (select coalesce(round(sum(kcal)), 0) from meals),
      'protein_g', (select coalesce(round(sum(protein_g), 1), 0) from meals),
      'carbs_g', (select coalesce(round(sum(carbs_g), 1), 0) from meals),
      'fat_g', (select coalesce(round(sum(fat_g), 1), 0) from meals),
      'sugar_g', (select coalesce(round(sum(sugar_g), 1), 0) from meals),
      'meal_count', (select count(*) from meals)),
    'meals', coalesce((select jsonb_agg(jsonb_build_object('time', to_char(meal_time, 'HH24:MI'), 'name', name, 'note', note,
        'kcal', round(kcal), 'protein_g', round(protein_g, 1), 'carbs_g', round(carbs_g, 1), 'fat_g', round(fat_g, 1), 'items', items) order by meal_time) from meals), '[]'::jsonb),
    'weight_kg', (select weight_kg from weight),
    'waist_cm', (select waist_cm from weight),
    'workouts', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'type', type, 'duration_min', duration_min, 'note', note,
        'volume_kg', round(volume_kg), 'exercises', exercises)) from wo), '[]'::jsonb)
  );
$$;

create or replace function public.coach_range_summary(from_date date, to_date date, p_user_id uuid default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with days as (select d::date as day from generate_series(from_date, to_date, interval '1 day') d),
  per_day as (select day, public.coach_daily_summary(day, p_user_id) s from days)
  select jsonb_build_object(
    'from', from_date, 'to', to_date,
    'averages', jsonb_build_object(
      'kcal_per_logged_day', (select round(avg((s->'totals'->>'kcal')::numeric)) from per_day where (s->'totals'->>'meal_count')::int > 0),
      'protein_g_per_logged_day', (select round(avg((s->'totals'->>'protein_g')::numeric), 1) from per_day where (s->'totals'->>'meal_count')::int > 0),
      'logged_food_days', (select count(*) from per_day where (s->'totals'->>'meal_count')::int > 0),
      'workout_count', (select coalesce(sum(jsonb_array_length(s->'workouts')), 0) from per_day),
      'first_weight_kg', (select (s->>'weight_kg')::numeric from per_day where s->>'weight_kg' is not null order by day limit 1),
      'last_weight_kg', (select (s->>'weight_kg')::numeric from per_day where s->>'weight_kg' is not null order by day desc limit 1)),
    'latest_weight', (select jsonb_build_object('date', entry_date, 'weight_kg', weight_kg) from measurement_entries
        where user_id = coalesce(p_user_id, auth.uid()) and weight_kg is not null and entry_date <= to_date
        order by entry_date desc, created_at desc limit 1),
    'days', (select jsonb_agg(s order by day) from per_day)
  );
$$;

-- Flat per-day view (RLS of the underlying tables applies via security_invoker).
create or replace view public.coach_daily_totals with (security_invoker = true) as
select m.user_id, m.entry_date as day,
  count(distinct m.id) meal_count,
  round(coalesce(sum(i.kcal), 0)) kcal,
  round(coalesce(sum(i.protein_g), 0), 1) protein_g,
  round(coalesce(sum(i.carbs_g), 0), 1) carbs_g,
  round(coalesce(sum(i.fat_g), 0), 1) fat_g,
  round(coalesce(sum(i.sugar_g), 0), 1) sugar_g
from meal_entries m left join meal_ingredients i on i.meal_id = m.id
group by m.user_id, m.entry_date;

grant execute on function public.coach_daily_summary(date, uuid) to authenticated, service_role;
grant execute on function public.coach_range_summary(date, date, uuid) to authenticated, service_role;
revoke execute on function public.coach_daily_summary(date, uuid) from public, anon;
revoke execute on function public.coach_range_summary(date, date, uuid) from public, anon;
grant select on public.coach_daily_totals to authenticated, service_role;
