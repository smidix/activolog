import { supabase } from './supabase';
import type { Food, Macros } from './nutrition';
import { per100FromRow, scale } from './nutrition';
import { isoDate, nowTime } from './date';
import { downscale } from './image';

export type MealIngredient = { id: string; meal_id: string; name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number; sugar_g: number; position: number };
export type Meal = { id: string; entry_date: string; meal_time: string; name: string | null; note: string | null; photo_url: string | null; meal_ingredients: MealIngredient[] };
export type MeasurementPhoto = { id: string; slot: 'front' | 'side' | 'back'; storage_path: string; created_at: string };
export type Measurement = { id: string; entry_date: string; weight_kg: number | null; waist_cm: number | null; chest_cm: number | null; arm_cm: number | null; thigh_cm: number | null; calf_cm: number | null; note: string | null; created_at: string; measurement_photos?: MeasurementPhoto[] };
export type WSet = { id: string; set_number: number; reps: number | null; weight_kg: number | null };
export type WExercise = { id: string; name: string; position: number; workout_sets: WSet[] };
export type Workout = { id: string; entry_date: string; name: string | null; type: string; duration_min: number | null; note: string | null; created_at: string; workout_exercises: WExercise[] };
export type RoutineExercise = { id?: string; name: string; position: number; default_sets: number; default_reps: number | null; default_weight_kg: number | null };
export type Routine = { id: string; name: string; notes: string | null; updated_at: string; workout_routine_exercises: RoutineExercise[] };

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export const ingredientMacros = (i: MealIngredient): Macros => ({ kcal: Number(i.kcal), protein: Number(i.protein_g), carbs: Number(i.carbs_g), fat: Number(i.fat_g), sugar: Number(i.sugar_g) });

const MEAL_SELECT = 'id, entry_date, meal_time, name, note, photo_url, meal_ingredients(id, meal_id, name, grams, kcal, protein_g, carbs_g, fat_g, sugar_g, position)';

function sortMeals(meals: Meal[]) {
  for (const m of meals) m.meal_ingredients.sort((a, b) => a.position - b.position);
  return meals;
}

export async function mealsForRange(from: string, to: string): Promise<Meal[]> {
  return sortMeals(check(await supabase.from('meal_entries').select(MEAL_SELECT).gte('entry_date', from).lte('entry_date', to).order('entry_date').order('meal_time')) as Meal[]);
}
export const mealsForDay = (day: string) => mealsForRange(day, day);

export async function recentMeals(limit = 30): Promise<Meal[]> {
  return sortMeals(check(await supabase.from('meal_entries').select(MEAL_SELECT).order('entry_date', { ascending: false }).order('meal_time', { ascending: false }).limit(limit)) as Meal[]);
}

/** Distinct foods from history, newest first, with per-100 g derived from stored absolute values. */
export async function recentFoods(): Promise<(Food & { lastGrams: number })[]> {
  const rows = check(await supabase.from('meal_ingredients').select('name, grams, kcal, protein_g, carbs_g, fat_g, sugar_g, created_at').order('created_at', { ascending: false }).limit(300)) as (MealIngredient & { created_at: string })[];
  const seen = new Set<string>();
  const out: (Food & { lastGrams: number })[] = [];
  for (const r of rows) {
    const k = r.name.trim().toLowerCase();
    if (seen.has(k)) continue;
    const per100 = per100FromRow(r);
    if (!per100) continue;
    seen.add(k);
    out.push({ key: `hist:${k}`, name: r.name, source: 'history', per100, unit: 'g', lastGrams: Number(r.grams) });
  }
  return out;
}

export type TrayItem = { food: Food; grams: number };

export async function saveMeal(userId: string, opts: { name: string; date?: string; items: TrayItem[]; photo?: File | null }) {
  const meal = check(await supabase.from('meal_entries').insert({ user_id: userId, entry_date: opts.date ?? isoDate(), meal_time: nowTime(), name: opts.name }).select('id').single()) as { id: string };
  const rows = opts.items.map((it, i) => {
    const m = scale(it.food.per100, it.grams); // absolute macros for grams eaten
    const r = (n: number) => Math.round(n * 10) / 10;
    return { meal_id: meal.id, user_id: userId, name: it.food.brand ? `${it.food.name} (${it.food.brand})` : it.food.name, grams: it.grams, kcal: Math.round(m.kcal), protein_g: r(m.protein), carbs_g: r(m.carbs), fat_g: r(m.fat), sugar_g: r(m.sugar), position: i };
  });
  const res = await supabase.from('meal_ingredients').insert(rows);
  if (res.error) { await supabase.from('meal_entries').delete().eq('id', meal.id); throw new Error(res.error.message); }
  if (opts.photo) {
    // Photo is best-effort: the meal is already saved, so a failed upload must not lose it.
    try { await setMealPhoto(userId, meal.id, opts.photo); } catch (e) { return { id: meal.id, photoError: e as Error }; }
  }
  return { id: meal.id, photoError: null as Error | null };
}

export async function setMealPhoto(userId: string, mealId: string, file: File) {
  const blob = await downscale(file);
  const type = blob.type || 'image/jpeg';
  const path = `${userId}/${mealId}-${Date.now()}.${type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'}`;
  check(await supabase.storage.from('meal-photos').upload(path, blob, { contentType: type, upsert: false }));
  const url = supabase.storage.from('meal-photos').getPublicUrl(path).data.publicUrl;
  check(await supabase.from('meal_entries').update({ photo_url: url }).eq('id', mealId));
  return url;
}

export async function deleteMeal(id: string) {
  check(await supabase.from('meal_ingredients').delete().eq('meal_id', id));
  check(await supabase.from('meal_entries').delete().eq('id', id));
}

export type CatalogItem = { id: string; name: string; kcal_per_100g: number; protein_per_100g: number; carbs_per_100g: number; fat_per_100g: number; sugar_per_100g: number };
export const catalogToFood = (c: CatalogItem): Food => ({ key: `custom:${c.id}`, name: c.name, source: 'custom', unit: 'g', per100: { kcal: Number(c.kcal_per_100g), protein: Number(c.protein_per_100g), carbs: Number(c.carbs_per_100g), fat: Number(c.fat_per_100g), sugar: Number(c.sugar_per_100g) } });

export async function catalog(): Promise<CatalogItem[]> {
  return check(await supabase.from('ingredient_catalog').select('id, name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, sugar_per_100g').order('name')) as CatalogItem[];
}
export async function addCatalog(userId: string, f: Omit<CatalogItem, 'id'>): Promise<CatalogItem> {
  return check(await supabase.from('ingredient_catalog').insert({ ...f, user_id: userId }).select('id, name, kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g, sugar_per_100g').single()) as CatalogItem;
}

// ---------- body ----------
export async function measurements(): Promise<Measurement[]> {
  return check(await supabase.from('measurement_entries').select('id, entry_date, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, calf_cm, note, created_at, measurement_photos(id, slot, storage_path, created_at)').order('entry_date').order('created_at')) as Measurement[];
}
/** One weight per day: updates today's row if it exists, otherwise inserts. */
export async function logWeight(userId: string, weight: number, date = isoDate(), waist?: number | null) {
  const existing = check(await supabase.from('measurement_entries').select('id').eq('entry_date', date).order('created_at', { ascending: false }).limit(1)) as { id: string }[];
  const patch: Record<string, unknown> = { weight_kg: weight };
  if (waist != null) patch.waist_cm = waist;
  if (existing[0]) check(await supabase.from('measurement_entries').update(patch).eq('id', existing[0].id));
  else check(await supabase.from('measurement_entries').insert({ ...patch, user_id: userId, entry_date: date }));
}
export async function deleteMeasurement(id: string) { check(await supabase.from('measurement_entries').delete().eq('id', id)); }

// ---------- gym ----------
const WORKOUT_SELECT = 'id, entry_date, name, type, duration_min, note, created_at, workout_exercises(id, name, position, workout_sets(id, set_number, reps, weight_kg))';
function sortWorkouts(ws: Workout[]) {
  for (const w of ws) { w.workout_exercises.sort((a, b) => a.position - b.position); for (const e of w.workout_exercises) e.workout_sets.sort((a, b) => a.set_number - b.set_number); }
  return ws;
}
export async function workouts(limit = 50): Promise<Workout[]> {
  return sortWorkouts(check(await supabase.from('workout_entries').select(WORKOUT_SELECT).order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(limit)) as Workout[]);
}
export async function workoutsForRange(from: string, to: string): Promise<Workout[]> {
  return sortWorkouts(check(await supabase.from('workout_entries').select(WORKOUT_SELECT).gte('entry_date', from).lte('entry_date', to).order('entry_date')) as Workout[]);
}
export async function workout(id: string): Promise<Workout> {
  return sortWorkouts([check(await supabase.from('workout_entries').select(WORKOUT_SELECT).eq('id', id).single()) as Workout])[0];
}
export async function deleteWorkout(id: string) {
  const w = await workout(id);
  const exIds = w.workout_exercises.map((e) => e.id);
  if (exIds.length) { check(await supabase.from('workout_sets').delete().in('exercise_id', exIds)); check(await supabase.from('workout_exercises').delete().in('id', exIds)); }
  check(await supabase.from('workout_entries').delete().eq('id', id));
}

export type SessionExercise = { name: string; sets: { reps: number | null; weight: number | null; done: boolean }[] };
export async function saveWorkout(userId: string, s: { name: string; date?: string; durationMin: number | null; note?: string; exercises: SessionExercise[] }) {
  const w = check(await supabase.from('workout_entries').insert({ user_id: userId, entry_date: s.date ?? isoDate(), name: s.name, type: 'strength', duration_min: s.durationMin, note: s.note || null }).select('id').single()) as { id: string };
  try {
    let pos = 0;
    for (const ex of s.exercises) {
      const anyDone = ex.sets.some((x) => x.done);
      const sets = ex.sets.filter((x) => (anyDone ? x.done : x.reps != null || x.weight != null));
      if (!ex.name.trim() || sets.length === 0) continue;
      const e = check(await supabase.from('workout_exercises').insert({ workout_id: w.id, user_id: userId, name: ex.name.trim(), position: pos++ }).select('id').single()) as { id: string };
      check(await supabase.from('workout_sets').insert(sets.map((x, i) => ({ exercise_id: e.id, user_id: userId, set_number: i + 1, reps: x.reps, weight_kg: x.weight }))));
    }
  } catch (err) { await deleteWorkout(w.id).catch(() => {}); throw err; }
  return w.id;
}

/** Last performed sets for an exercise name (for prefilling). */
export async function lastSetsFor(name: string): Promise<WSet[]> {
  const ex = check(await supabase.from('workout_exercises').select('id, created_at, workout_sets(id, set_number, reps, weight_kg)').ilike('name', name).order('created_at', { ascending: false }).limit(1)) as { workout_sets: WSet[] }[];
  return (ex[0]?.workout_sets ?? []).sort((a, b) => a.set_number - b.set_number);
}

export const volume = (w: Workout) => w.workout_exercises.reduce((a, e) => a + e.workout_sets.reduce((b, s) => b + (Number(s.reps) || 0) * (Number(s.weight_kg) || 0), 0), 0);

const ROUTINE_SELECT = 'id, name, notes, updated_at, workout_routine_exercises(id, name, position, default_sets, default_reps, default_weight_kg)';
export async function routines(): Promise<Routine[]> {
  const rs = check(await supabase.from('workout_routines').select(ROUTINE_SELECT).order('updated_at', { ascending: false })) as Routine[];
  for (const r of rs) r.workout_routine_exercises.sort((a, b) => a.position - b.position);
  return rs;
}
export async function routine(id: string): Promise<Routine> {
  const r = check(await supabase.from('workout_routines').select(ROUTINE_SELECT).eq('id', id).single()) as Routine;
  r.workout_routine_exercises.sort((a, b) => a.position - b.position);
  return r;
}
export async function saveRoutine(userId: string, r: { id?: string; name: string; notes: string | null; exercises: RoutineExercise[] }) {
  let id = r.id;
  if (id) check(await supabase.from('workout_routines').update({ name: r.name, notes: r.notes }).eq('id', id));
  else id = (check(await supabase.from('workout_routines').insert({ user_id: userId, name: r.name, notes: r.notes }).select('id').single()) as { id: string }).id;
  check(await supabase.from('workout_routine_exercises').delete().eq('routine_id', id));
  const rows = r.exercises.filter((e) => e.name.trim()).map((e, i) => ({ routine_id: id, user_id: userId, name: e.name.trim(), position: i, default_sets: e.default_sets || 3, default_reps: e.default_reps, default_weight_kg: e.default_weight_kg }));
  if (rows.length) check(await supabase.from('workout_routine_exercises').insert(rows));
  return id!;
}
export async function deleteRoutine(id: string) { check(await supabase.from('workout_routines').delete().eq('id', id)); }

export async function exerciseNames(): Promise<string[]> {
  const [a, b] = await Promise.all([
    supabase.from('workout_exercises').select('name').order('created_at', { ascending: false }).limit(500),
    supabase.from('workout_routine_exercises').select('name').limit(500),
  ]);
  const names = [...(a.data ?? []), ...(b.data ?? [])].map((r: { name: string }) => r.name.trim());
  return [...new Set(names)].filter(Boolean);
}
