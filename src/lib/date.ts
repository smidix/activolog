const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date as YYYY-MM-DD (not UTC). */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nowTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
export const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDate(d); };
export const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86400000);

const dayFmt = new Intl.DateTimeFormat('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' });
const shortFmt = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short' });
export function dayLabel(iso: string) {
  const today = isoDate();
  if (iso === today) return 'Idag';
  if (iso === addDays(today, -1)) return 'Igår';
  const s = dayFmt.format(new Date(iso + 'T12:00:00'));
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const shortDate = (iso: string) => shortFmt.format(new Date(iso + 'T12:00:00'));
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
export function relDays(iso: string) {
  const n = daysBetween(iso, isoDate());
  if (n <= 0) return 'idag';
  if (n === 1) return 'igår';
  return `${n} dagar sedan`;
}
