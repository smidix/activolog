import { supabase } from './supabase';
import { daysBetween, isoDate } from './date';
import { downscale } from './image';
import type { Measurement, MeasurementPhoto } from './db';

/**
 * Weight sanity filter. Anything outside this range is treated as a typo/junk entry
 * (e.g. a stray 34.5 kg) and ignored for stats, chart and history. The row itself is kept.
 */
export const WEIGHT_MIN = 45;
export const WEIGHT_MAX = 250;
export const saneWeight = (n: unknown): n is number => n != null && Number.isFinite(Number(n)) && Number(n) >= WEIGHT_MIN && Number(n) <= WEIGHT_MAX;

export type Field = 'weight_kg' | 'waist_cm' | 'chest_cm' | 'arm_cm' | 'thigh_cm' | 'calf_cm';
export const FIELDS: { key: Field; label: string; unit: string; /** lower is better */ down: boolean; min: number; max: number }[] = [
  { key: 'weight_kg', label: 'Vikt', unit: 'kg', down: true, min: WEIGHT_MIN, max: WEIGHT_MAX },
  { key: 'waist_cm', label: 'Midja', unit: 'cm', down: true, min: 40, max: 200 },
  { key: 'chest_cm', label: 'Bröst', unit: 'cm', down: false, min: 50, max: 200 },
  { key: 'arm_cm', label: 'Arm', unit: 'cm', down: false, min: 15, max: 70 },
  { key: 'thigh_cm', label: 'Lår', unit: 'cm', down: false, min: 25, max: 110 },
  { key: 'calf_cm', label: 'Vad', unit: 'cm', down: false, min: 20, max: 70 },
];
export const SLOTS = [{ key: 'front', label: 'Framifrån' }, { key: 'side', label: 'Sida' }, { key: 'back', label: 'Bakifrån' }] as const;
export type Slot = (typeof SLOTS)[number]['key'];

export type Day = {
  date: string;
  ids: string[];
  values: Partial<Record<Field, number>>;
  /** latest photo per slot that day */
  photos: (MeasurementPhoto & { entry_id: string })[];
  note: string | null;
  ignored: number;
};

/**
 * Old app inserted a new row per save, so one day can have several rows (photo-only rows, quick corrections).
 * Merge per day: for each field the most recently created non-null, plausible value wins.
 */
export function mergeDays(ms: Measurement[]): Day[] {
  const by = new Map<string, Measurement[]>();
  for (const m of ms) by.set(m.entry_date, [...(by.get(m.entry_date) ?? []), m]);
  const days: Day[] = [];
  for (const [date, rows] of by) {
    rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const d: Day = { date, ids: rows.map((r) => r.id), values: {}, photos: [], note: null, ignored: 0 };
    const slot = new Map<string, Day['photos'][number]>();
    for (const r of rows) {
      for (const f of FIELDS) {
        const v = r[f.key];
        if (v == null) continue;
        if (Number(v) >= f.min && Number(v) <= f.max) d.values[f.key] = Number(v);
        else d.ignored++;
      }
      if (r.note) d.note = r.note;
      for (const p of [...(r.measurement_photos ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))) slot.set(p.slot, { ...p, entry_id: r.id });
    }
    d.photos = SLOTS.map((s) => slot.get(s.key)).filter((p): p is Day['photos'][number] => !!p);
    days.push(d);
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

export type WeightPoint = { date: string; kg: number };
export const weightSeries = (days: Day[]): WeightPoint[] => days.filter((d) => d.values.weight_kg != null).map((d) => ({ date: d.date, kg: d.values.weight_kg! }));

export function weightStats(pts: WeightPoint[]) {
  const latest = pts.at(-1) ?? null;
  const first = pts[0] ?? null;
  // Most recent weigh-in at least 6 days before the latest one.
  const weekAgo = latest ? [...pts].reverse().find((p) => daysBetween(p.date, latest.date) >= 6) ?? null : null;
  const lowest = pts.length ? pts.reduce((a, b) => (b.kg < a.kg ? b : a)) : null;
  return { latest, first, weekAgo, lowest, total: latest && first && pts.length > 1 ? latest.kg - first.kg : null, week: latest && weekAgo ? latest.kg - weekAgo.kg : null };
}

/** Signed URLs for private progress photos. Missing objects map to null. */
export async function signPhotos(paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  if (!paths.length) return out;
  const { data, error } = await supabase.storage.from('progress-photos').createSignedUrls(paths, 3600);
  if (error) throw new Error(error.message);
  for (const r of data ?? []) if (r.path) out[r.path] = r.error ? null : r.signedUrl;
  for (const p of paths) if (!(p in out)) out[p] = null;
  return out;
}

/**
 * Save a body check-in: one row per day (updates the day's newest row, else inserts),
 * optional extra measurements and front/side/back photos (replacing that day's photo in the same slot).
 */
export async function saveCheckin(userId: string, opts: { date?: string; values: Partial<Record<Field, number | null>>; note?: string | null; photos?: Partial<Record<Slot, File>> }) {
  const date = opts.date ?? isoDate();
  const { data: existing, error } = await supabase.from('measurement_entries').select('id').eq('entry_date', date).order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(opts.values)) if (v != null) patch[k] = v;
  if (opts.note) patch.note = opts.note;
  let id = existing?.[0]?.id as string | undefined;
  if (id) { if (Object.keys(patch).length) { const r = await supabase.from('measurement_entries').update(patch).eq('id', id); if (r.error) throw new Error(r.error.message); } }
  else {
    const r = await supabase.from('measurement_entries').insert({ ...patch, user_id: userId, entry_date: date }).select('id').single();
    if (r.error) throw new Error(r.error.message);
    id = r.data.id as string;
  }
  const failed: string[] = [];
  for (const [slot, file] of Object.entries(opts.photos ?? {}) as [Slot, File][]) {
    try {
      const blob = await downscale(file);
      const type = blob.type || 'image/jpeg';
      const path = `${userId}/${id}/${slot}-${Date.now()}.${type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'}`;
      const up = await supabase.storage.from('progress-photos').upload(path, blob, { contentType: type, upsert: false });
      if (up.error) throw new Error(up.error.message);
      const old = await supabase.from('measurement_photos').select('id, storage_path').eq('entry_id', id).eq('slot', slot);
      const ins = await supabase.from('measurement_photos').insert({ entry_id: id, user_id: userId, slot, storage_path: path });
      if (ins.error) { await supabase.storage.from('progress-photos').remove([path]); throw new Error(ins.error.message); }
      if (old.data?.length) {
        await supabase.from('measurement_photos').delete().in('id', old.data.map((o) => o.id));
        await supabase.storage.from('progress-photos').remove(old.data.map((o) => o.storage_path));
      }
    } catch { failed.push(slot); }
  }
  return { id, failed };
}

/** Delete a whole day (all rows + their photos; measurement_photos cascade on the FK). */
export async function deleteDay(day: Day) {
  const paths = day.photos.map((p) => p.storage_path);
  const all = await supabase.from('measurement_photos').select('storage_path').in('entry_id', day.ids);
  const r = await supabase.from('measurement_entries').delete().in('id', day.ids);
  if (r.error) throw new Error(r.error.message);
  const rm = [...new Set([...paths, ...(all.data ?? []).map((x) => x.storage_path)])];
  if (rm.length) await supabase.storage.from('progress-photos').remove(rm);
}

export async function deletePhoto(p: MeasurementPhoto) {
  const r = await supabase.from('measurement_photos').delete().eq('id', p.id);
  if (r.error) throw new Error(r.error.message);
  await supabase.storage.from('progress-photos').remove([p.storage_path]);
}
