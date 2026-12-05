/**
 * Nutrition model (EU / Livsmedelsverket standard):
 *  - A food's canonical values are ALWAYS per 100 g (or 100 ml for liquids).
 *  - The user logs grams eaten. Absolute macros = per100 * grams / 100.
 *  - The per-100 g column is never "one serving".
 */
export type Per100 = { kcal: number; protein: number; carbs: number; fat: number; sugar: number };
export type Macros = { kcal: number; protein: number; carbs: number; fat: number; sugar: number };
export type FoodSource = 'slv' | 'off' | 'custom' | 'history';

export type Food = {
  key: string; // stable id, e.g. "slv:1234", "off:7310865004703", "custom:<uuid>", "hist:<name>"
  name: string;
  source: FoodSource;
  per100: Per100;
  unit: 'g' | 'ml';
  brand?: string;
};

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, sugar: 0 };

export function scale(per100: Per100, grams: number): Macros {
  const f = (grams || 0) / 100;
  return { kcal: per100.kcal * f, protein: per100.protein * f, carbs: per100.carbs * f, fat: per100.fat * f, sugar: per100.sugar * f };
}

export function sum(list: Macros[]): Macros {
  return list.reduce((a, m) => ({ kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat, sugar: a.sugar + m.sugar }), { ...ZERO });
}

/** Back-derive per-100 g values from a stored meal_ingredients row (absolute macros + grams). */
export function per100FromRow(r: { grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number; sugar_g: number }): Per100 | null {
  const g = Number(r.grams);
  if (!g || g <= 0) return null;
  const k = 100 / g;
  return { kcal: Number(r.kcal) * k, protein: Number(r.protein_g) * k, carbs: Number(r.carbs_g) * k, fat: Number(r.fat_g) * k, sugar: Number(r.sugar_g) * k };
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const fmtK = (n: number) => Math.round(n).toLocaleString('sv-SE');
export const fmtG = (n: number) => (n >= 10 ? Math.round(n) : round1(n)).toLocaleString('sv-SE');

export const SLOTS = ['Frukost', 'Lunch', 'Middag', 'Mellanmål'] as const;
export type Slot = (typeof SLOTS)[number];
export function slotForTime(d = new Date()): Slot {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h < 10.5) return 'Frukost';
  if (h < 14.5) return 'Lunch';
  if (h < 16.5) return 'Mellanmål';
  if (h < 21) return 'Middag';
  return 'Mellanmål';
}
