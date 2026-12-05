// Livsmedelsverkets livsmedelsdatabas (CC BY 4.0). Values are per 100 g ätlig del.
import type { Food, Per100 } from './nutrition';

const API = 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel';
// Browsers do not allow setting User-Agent from JS; the header is sent by the sync script.
const IDX_KEY = 'al:slvIndex:v1';
const NUT_KEY = 'al:slvNut:v1';

export type SlvItem = { nummer: number; namn: string };
type Indexed = SlvItem & { norm: string; words: string[] };

const norm = (s: string) => s.toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e').replace(/[^a-z0-9%,. ]+/g, ' ').replace(/\s+/g, ' ').trim();

let index: Indexed[] | null = null;
let loading: Promise<Indexed[]> | null = null;

function build(items: SlvItem[]): Indexed[] {
  return items.map((i) => { const n = norm(i.namn); return { ...i, norm: n, words: n.split(/[ ,.]+/).filter(Boolean) }; });
}

async function fetchAllFromApi(): Promise<SlvItem[]> {
  const out: SlvItem[] = [];
  let offset = 0, total = Infinity;
  while (offset < total) {
    const r = await fetch(`${API}?offset=${offset}&limit=500&sprak=1`, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('Livsmedelsverket svarar inte');
    const j = await r.json();
    total = j._meta.totalRecords;
    for (const f of j.livsmedel) out.push({ nummer: f.nummer, namn: f.namn });
    offset += 500;
  }
  return out;
}

export function loadSlvIndex(): Promise<Indexed[]> {
  if (index) return Promise.resolve(index);
  if (loading) return loading;
  loading = (async () => {
    try {
      const cached = localStorage.getItem(IDX_KEY);
      if (cached) { index = build(JSON.parse(cached)); return index; }
    } catch { /* ignore */ }
    let items: SlvItem[];
    try {
      const r = await fetch('/data/slv-foods.json');
      if (!r.ok) throw new Error();
      items = (await r.json()).foods;
    } catch {
      items = await fetchAllFromApi();
    }
    try { localStorage.setItem(IDX_KEY, JSON.stringify(items)); } catch { /* quota */ }
    index = build(items);
    return index;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

// Small nudges so everyday staples outrank offal / dishes for short queries like "kyckling" or "ägg".
const COMMON = new Set(['brostfile', 'file', 'kott', 'farsk', 'okokt', 'kokt', 'ratt', 'mellanmjolk', 'standardmjolk', 'naturell', 'fullkorn']);
const RARE = new Set(['mage', 'lever', 'hjarta', 'njure', 'tunga', 'blod', 'krav', 'skinn.']);

/**
 * Client-side search over the full SLV list. Every query token must match a word (exact > prefix > substring).
 * Compound queries ("kycklingbröst") fall back to matching the name with spaces removed.
 */
export function searchSlv(idx: Indexed[], q: string, limit = 40): SlvItem[] {
  const qn = norm(q);
  if (!qn) return [];
  const toks = qn.split(' ');
  const scored: { item: Indexed; s: number }[] = [];
  const run = (compound: boolean) => {
    for (const it of idx) {
      let s = 0, ok = true;
      if (compound) {
        if (!it.norm.replace(/[ ,.]/g, '').includes(qn.replace(/ /g, ''))) continue;
        s = 5;
      } else {
        for (const t of toks) {
          const exact = it.words.indexOf(t);
          const wi = exact >= 0 ? exact : it.words.findIndex((w) => w.startsWith(t));
          if (exact === 0) s += 9;
          else if (exact > 0) s += 6 - Math.min(exact, 3) * 0.5;
          else if (wi === 0) s += 6;
          else if (wi > 0) s += 4 - Math.min(wi, 3) * 0.5;
          else if (it.norm.includes(t)) s += 1.5;
          else if (toks.length === 1 && it.norm.replace(/[ ,.]/g, '').startsWith(t)) s += 10; // "notfars" → "Nöt färs"
          else { ok = false; break; }
        }
        if (!ok) continue;
        if (it.norm.startsWith(qn)) s += 4;
      }
      if (it.words.some((w) => w === 'ra' || w === 'ratt' || w === 'okokt')) s += 0.6; // raw: what you usually weigh
      if (it.words.some((w) => COMMON.has(w))) s += 1.2;
      if (it.words.some((w) => RARE.has(w)) && !toks.some((t) => RARE.has(t))) s -= 2.5;
      s -= it.norm.length / 60;
      scored.push({ item: it, s });
    }
  };
  run(false);
  if (!scored.length) run(true);
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => ({ nummer: x.item.nummer, namn: x.item.namn }));
}

type Naring = { namn: string; euroFIRkod: string; varde: number; enhet: string };

function pick(rows: Naring[], code: string, unit?: string) {
  const r = rows.find((x) => x.euroFIRkod === code && (!unit || x.enhet.toLowerCase() === unit));
  return r ? Number(r.varde) || 0 : 0;
}

export function mapSlvNutrients(rows: Naring[]): Per100 {
  return {
    kcal: pick(rows, 'ENERC', 'kcal'),
    protein: pick(rows, 'PROT'),
    carbs: pick(rows, 'CHO'),
    fat: pick(rows, 'FAT'),
    sugar: pick(rows, 'SUGAR'),
  };
}

export async function slvFood(item: SlvItem): Promise<Food> {
  let cache: Record<string, Per100> = {};
  try { cache = JSON.parse(localStorage.getItem(NUT_KEY) || '{}'); } catch { /* ignore */ }
  let per100 = cache[item.nummer];
  if (!per100) {
    const r = await fetch(`${API}/${item.nummer}/naringsvarden?sprak=1`, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('Kunde inte hämta näringsvärden från Livsmedelsverket');
    per100 = mapSlvNutrients(await r.json());
    cache[item.nummer] = per100;
    try { localStorage.setItem(NUT_KEY, JSON.stringify(cache)); } catch { /* quota */ }
  }
  return { key: `slv:${item.nummer}`, name: item.namn, source: 'slv', per100, unit: 'g' };
}
