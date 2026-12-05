# Coach summary functions

How an AI coach (or any script) can read one user's Activolog data. Everything is read‑only and user‑scoped.

## Tables (source of truth)

| Table | What | Key columns |
|---|---|---|
| `meal_entries` | One logged meal | `user_id, entry_date, entry_time, name` (slot: Frukost/Lunch/Middag/Mellanmål or custom), `note` |
| `meal_ingredients` | Foods in a meal, **absolute values for the amount eaten** | `meal_entry_id, name, grams, kcal, protein_g, carbs_g, fat_g, sugar_g` |
| `ingredient_catalog` | User's custom foods, **per 100 g** | |
| `measurement_entries` | Body weight / waist, one row per day | `entry_date, weight_kg, waist_cm` |
| `workout_entries` → `workout_exercises` → `workout_sets` | Logged sessions | `entry_date, name, type, duration_min` / `name, position` / `set_number, reps, weight_kg` |
| `workout_routines` → `workout_routine_exercises` | Saved templates | `name` / `name, position, default_sets, default_reps, default_weight_kg` |

All have RLS `auth.uid() = user_id`.

## Coach functions (SECURITY INVOKER, so RLS still applies)

* `coach_daily_summary(day date, p_user_id uuid default null) → jsonb`
  `{date, totals{kcal,protein_g,carbs_g,fat_g,sugar_g,meal_count}, meals[{time,name,note,kcal,…,items[]}], weight_kg, waist_cm, workouts[{name,type,duration_min,note,volume_kg,exercises[{name,sets,volume_kg,set_list}]}]}`
* `coach_range_summary(from_date date, to_date date, p_user_id uuid default null) → jsonb`
  `{from, to, averages{kcal_per_logged_day, protein_g_per_logged_day, logged_food_days, workout_count, first_weight_kg, last_weight_kg}, latest_weight{date,weight_kg}, days[ daily summary … ]}`
* View `coach_daily_totals(user_id, day, meal_count, kcal, protein_g, carbs_g, fat_g, sugar_g)` (`security_invoker = true`).

`p_user_id` defaults to `auth.uid()`. EXECUTE is granted to `authenticated` and `service_role` only (revoked from `public`/`anon`).
Averages are per **logged** day so empty days don't drag the numbers down; check `logged_food_days` before judging intake.


## Pulling "today + last 7 days" "today + last 7 days"

Admin/SQL path (service role, RLS bypassed, so always pass the user id):

```sql
select coach_daily_summary(current_date, '<user-uuid>');
select coach_range_summary(current_date - 6, current_date, '<user-uuid>');
```

Note `current_date` is UTC on the server; for your own time zone use e.g. `(now() at time zone 'Europe/Stockholm')::date`.

Quick table of totals:

```sql
select day, kcal, protein_g, meal_count
from coach_daily_totals
where user_id = '<user-uuid>' and day >= current_date - 6
order by day;
```

As the signed‑in user (supabase-js, RLS enforced, no id needed):

```ts
const { data } = await supabase.rpc('coach_range_summary', { from_date: '2026-10-26', to_date: '2026-11-01' });
const { data: today } = await supabase.rpc('coach_daily_summary', { day: '2026-11-01' });
```

In the app, `src/lib/coach/export.ts` exposes `coachLast7()` (RPC first, client‑side fallback) and Inställningar → Coach
copies that JSON to the clipboard.

## Interpreting

* kcal/macros are already scaled to grams eaten — never multiply again.
* `volume_kg` = Σ reps × kg over logged sets.
* Weight: one row per day; use `latest_weight` and `first/last_weight_kg` for trend.
