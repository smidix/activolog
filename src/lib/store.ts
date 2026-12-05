// Small localStorage helpers: favourites, last grams per food, goals.
import type { Food } from './nutrition';

function read<T>(k: string, fallback: T): T {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } }

export const favorites = {
  list: (): Food[] => read<Food[]>('al:favorites', []),
  has: (key: string) => favorites.list().some((f) => f.key === key),
  toggle(food: Food): boolean {
    const l = favorites.list();
    const i = l.findIndex((f) => f.key === food.key);
    if (i >= 0) { l.splice(i, 1); write('al:favorites', l); return false; }
    write('al:favorites', [food, ...l].slice(0, 60)); return true;
  },
};

export const lastGrams = {
  get: (key: string): number | undefined => read<Record<string, number>>('al:lastGrams', {})[key],
  set(key: string, g: number) { const m = read<Record<string, number>>('al:lastGrams', {}); m[key] = g; write('al:lastGrams', m); },
};

export type Goals = { kcal: number; protein: number };
export const goals = {
  get: (): Goals => read<Goals>('al:goals', { kcal: 2500, protein: 160 }),
  set: (g: Goals) => write('al:goals', g),
};

export { read as readLS, write as writeLS };
