/**
 * Coach export: builds the same JSON shape as the SQL RPCs
 * `coach_daily_summary(day)` / `coach_range_summary(from_date, to_date)` from the client,
 * using the signed-in user's session (RLS-scoped). Intended for a future Edge Function / MCP tool.
 *
 * Prefer the RPC when you can (`supabase.rpc('coach_range_summary', {...})`); this module is a
 * fallback that does not depend on the SQL functions existing.
 */
import { supabase } from '../supabase';
import { addDays, hhmm, isoDate } from '../date';
import { ingredientMacros, mealsForRange, measurements, volume, workoutsForRange, type Meal, type Measurement, type Workout } from '../db';
import { sum } from '../nutrition';

const r1 = (n: number) => Math.round(n * 10) / 10;

export type CoachDay = {
  date: string;
  totals: { kcal: number; protein_g: number; carbs_g: number; fat_g: number; sugar_g: number; meal_count: number };
  meals: { time: string; name: string | null; note: string | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number; items: { name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number; sugar_g: number }[] }[];
  weight_kg: number | null;
  waist_cm: number | null;
  workouts: { name: string | null; type: string; duration_min: number | null; note: string | null; volume_kg: number; exercises: { name: string; sets: number; volume_kg: number; set_list: { set: number; reps: number | null; weight_kg: number | null }[] }[] }[];
};

export type CoachRange = {
  from: string; to: string;
  averages: { kcal_per_logged_day: number | null; protein_g_per_logged_day: number | null; logged_food_days: number; workout_count: number; first_weight_kg: number | null; last_weight_kg: number | null };
  latest_weight: { date: string; weight_kg: number } | null;
  days: CoachDay[];
};

function buildDay(date: string, meals: Meal[], ms: Measurement[], ws: Workout[]): CoachDay {
  const dm = meals.filter((m) => m.entry_date === date);
  const mealOut = dm.map((m) => {
    const t = sum(m.meal_ingredients.map(ingredientMacros));
    return {
      time: hhmm(m.meal_time), name: m.name, note: m.note,
      kcal: Math.round(t.kcal), protein_g: r1(t.protein), carbs_g: r1(t.carbs), fat_g: r1(t.fat),
      items: m.meal_ingredients.map((i) => ({ name: i.name, grams: i.grams == null ? null : Number(i.grams), kcal: Number(i.kcal), protein_g: Number(i.protein_g), carbs_g: Number(i.carbs_g), fat_g: Number(i.fat_g), sugar_g: Number(i.sugar_g) })),
    };
  });
  const t = sum(dm.flatMap((m) => m.meal_ingredients.map(ingredientMacros)));
  const w = ms.filter((m) => m.entry_date === date && m.weight_kg != null).at(-1);
  return {
    date,
    totals: { kcal: Math.round(t.kcal), protein_g: r1(t.protein), carbs_g: r1(t.carbs), fat_g: r1(t.fat), sugar_g: r1(t.sugar), meal_count: dm.length },
    meals: mealOut,
    weight_kg: w ? Number(w.weight_kg) : null,
    waist_cm: w?.waist_cm != null ? Number(w.waist_cm) : null,
    workouts: ws.filter((x) => x.entry_date === date).map((x) => ({
      name: x.name, type: x.type, duration_min: x.duration_min, note: x.note, volume_kg: Math.round(volume(x)),
      exercises: x.workout_exercises.map((e) => ({
        name: e.name, sets: e.workout_sets.length,
        volume_kg: Math.round(e.workout_sets.reduce((a, s) => a + (Number(s.reps) || 0) * (Number(s.weight_kg) || 0), 0)),
        set_list: e.workout_sets.map((s) => ({ set: s.set_number, reps: s.reps, weight_kg: s.weight_kg == null ? null : Number(s.weight_kg) })),
      })),
    })),
  };
}

export async function buildCoachRange(from: string, to: string): Promise<CoachRange> {
  const [meals, ms, ws] = await Promise.all([mealsForRange(from, to), measurements(), workoutsForRange(from, to)]);
  const days: CoachDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(buildDay(d, meals, ms, ws));
  const logged = days.filter((d) => d.totals.meal_count > 0);
  const weights = days.filter((d) => d.weight_kg != null);
  const latest = ms.filter((m) => m.weight_kg != null && m.entry_date <= to).at(-1);
  return {
    from, to,
    averages: {
      kcal_per_logged_day: logged.length ? Math.round(logged.reduce((a, d) => a + d.totals.kcal, 0) / logged.length) : null,
      protein_g_per_logged_day: logged.length ? r1(logged.reduce((a, d) => a + d.totals.protein_g, 0) / logged.length) : null,
      logged_food_days: logged.length,
      workout_count: days.reduce((a, d) => a + d.workouts.length, 0),
      first_weight_kg: weights[0]?.weight_kg ?? null,
      last_weight_kg: weights.at(-1)?.weight_kg ?? null,
    },
    latest_weight: latest ? { date: latest.entry_date, weight_kg: Number(latest.weight_kg) } : null,
    days,
  };
}

export async function buildCoachDay(day = isoDate()): Promise<CoachDay> {
  return (await buildCoachRange(day, day)).days[0];
}

/** Today + previous 6 days, preferring the server RPC and falling back to client assembly. */
export async function coachLast7(today = isoDate()): Promise<CoachRange> {
  const from = addDays(today, -6);
  const { data, error } = await supabase.rpc('coach_range_summary', { from_date: from, to_date: today });
  if (!error && data) return data as CoachRange;
  return buildCoachRange(from, today);
}
