import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useUserId } from '../lib/auth';
import { measurements } from '../lib/db';
import { FIELDS, SLOTS, WEIGHT_MAX, WEIGHT_MIN, deleteDay, deletePhoto, mergeDays, saveCheckin, signPhotos, weightSeries, weightStats, type Day, type Field, type Slot } from '../lib/body';
import { dayLabel, isoDate, shortDate } from '../lib/date';
import { round1 } from '../lib/nutrition';
import { BigNumberInput, Button, Card, Empty, ErrorBox, Header, SectionTitle, Spinner, StepButton, Val, toast, useLoad } from '../components/ui';
import { WeightChart } from '../components/WeightChart';
import { Lightbox, Thumb, type LightItem } from '../components/Lightbox';

const fmt1 = (n: number) => round1(n).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num = (s: string) => { const v = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(v) ? v : null; };
const EXTRA = FIELDS.filter((f) => f.key !== 'weight_kg');
const slotLabel = (s: string) => SLOTS.find((x) => x.key === s)?.label ?? s;

export default function Kropp() {
  const userId = useUserId();
  const [sp] = useSearchParams();
  const ms = useLoad(() => measurements(), []);
  const days = useMemo(() => mergeDays(ms.data ?? []), [ms.data]);
  const pts = useMemo(() => weightSeries(days), [days]);
  const st = weightStats(pts);
  const ignored = days.reduce((a, d) => a + d.ignored, 0);
  const today = isoDate();
  const todayDay = days.find((d) => d.date === today);

  const [kg, setKg] = useState('');
  const [extra, setExtra] = useState<Partial<Record<Field, string>>>({});
  const [photos, setPhotos] = useState<Partial<Record<Slot, File>>>({});
  const [showMore, setShowMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const input = useRef<HTMLInputElement>(null);
  const filled = useRef(false);
  useEffect(() => { if (st.latest && !filled.current) { filled.current = true; setKg(fmt1(st.latest.kg)); } }, [st.latest]);
  useEffect(() => { if (sp.get('ny')) setTimeout(() => input.current?.select(), 200); }, [sp]);

  // Signed URLs for all progress photos (private bucket).
  const allPhotos = useMemo(() => [...days].reverse().flatMap((d) => d.photos.map((p) => ({ ...p, day: d }))), [days]);
  const pathKey = allPhotos.map((p) => p.storage_path).join('|');
  const urls = useLoad(() => signPhotos(allPhotos.map((p) => p.storage_path)), [pathKey]);
  const [view, setView] = useState<number | null>(null);
  const lightItems: LightItem[] = allPhotos.map((p) => ({ src: urls.data?.[p.storage_path] ?? null, title: `${dayLabel(p.day.date)} · ${slotLabel(p.slot)}`, sub: p.day.values.weight_kg != null ? `${fmt1(p.day.values.weight_kg)} kg${p.day.values.waist_cm != null ? ` · midja ${fmt1(p.day.values.waist_cm)} cm` : ''}` : undefined }));

  async function save() {
    const v = num(kg);
    const values: Partial<Record<Field, number | null>> = {};
    if (v != null) {
      if (v < WEIGHT_MIN || v > WEIGHT_MAX) { setErr(new Error(`Ange en vikt mellan ${WEIGHT_MIN} och ${WEIGHT_MAX} kg`)); return; }
      values.weight_kg = v;
    }
    for (const f of EXTRA) {
      const x = num(extra[f.key] ?? '');
      if (x == null) continue;
      if (x < f.min || x > f.max) { setErr(new Error(`${f.label}: ange ${f.min}–${f.max} ${f.unit}`)); return; }
      values[f.key] = x;
    }
    if (!Object.keys(values).length && !Object.keys(photos).length) { setErr(new Error('Ange en vikt, ett mått eller en bild')); return; }
    setBusy(true); setErr(null);
    try {
      const prev = [...pts].reverse().find((p) => p.date !== today);
      const r = await saveCheckin(userId, { date: today, values, photos });
      const n = Object.keys(photos).length - r.failed.length;
      toast(v != null ? 'Vikt sparad' : 'Sparat', [v != null ? `${fmt1(v)} kg${prev ? ` · ${signed(v - prev.kg)} sedan förra` : ''}` : null, n ? `${n} bild${n > 1 ? 'er' : ''}` : null, r.failed.length ? `${r.failed.length} bild(er) misslyckades` : null].filter(Boolean).join(' · '));
      setExtra({}); setPhotos({});
      ms.reload();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  const step = (d: number) => setKg(fmt1((num(kg) ?? 0) + d));
  const todayLogged = todayDay?.values.weight_kg != null;
  const lastVal = (k: Field) => [...days].reverse().find((d) => d.values[k] != null)?.values[k];
  const history = [...days].reverse().slice(0, 60);
  const gallery = [...days].reverse().filter((d) => d.photos.length);

  return (
    <div>
      <Header title="Kropp" />
      <div className="px-5 flex flex-col gap-3 stagger">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold">{todayLogged ? 'Dagens vikt' : 'Väg in dig idag'}</span>
            {todayLogged && <span className="text-xs font-medium text-accent bg-accent/10 rounded-full px-2.5 py-1">✓ Loggad idag</span>}
          </div>
          <div className="flex items-center gap-3 mt-4">
            <StepButton dir={-1} onClick={() => step(-0.1)} />
            <BigNumberInput inputRef={input} value={kg} onChange={setKg} unit="kg" placeholder="0,0" />
            <StepButton dir={1} onClick={() => step(0.1)} />
          </div>
          {showMore ? (
            <div className="mt-4 fade-in">
              <div className="grid grid-cols-2 gap-2">
                {EXTRA.map((f) => {
                  const last = lastVal(f.key);
                  return (
                    <label key={f.key} className="flex flex-col gap-1">
                      <span className="text-xs text-muted">{f.label}</span>
                      <span className="relative">
                        <input className="field num pr-11 text-right" inputMode="decimal" placeholder={last != null ? fmt1(last) : '0'} value={extra[f.key] ?? ''} onChange={(e) => setExtra({ ...extra, [f.key]: e.target.value })} />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted text-sm pointer-events-none">{f.unit}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="text-xs text-muted mt-4 mb-1.5">Progressbilder</div>
              <div className="grid grid-cols-3 gap-2">
                {SLOTS.map((s) => <PhotoPick key={s.key} label={s.label} file={photos[s.key]} onPick={(f) => setPhotos({ ...photos, [s.key]: f ?? undefined })} existing={!!todayDay?.photos.find((p) => p.slot === s.key)} />)}
              </div>
            </div>
          ) : <button className="press text-sm text-steel mt-3 h-10 px-1" onClick={() => setShowMore(true)}>+ Mått & bilder</button>}
          <div className="mt-3"><ErrorBox error={err} /></div>
          <Button full className="mt-3 min-h-14 text-[17px]" onClick={save} disabled={busy}>{busy ? 'Sparar…' : todayLogged ? 'Uppdatera' : 'Spara'}</Button>
        </Card>

        {st.latest && (
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Nu" value={<Val v={fmt1(st.latest.kg)} unit="kg" />} />
            <Stat label="7 dagar" value={st.week != null ? <Delta n={st.week} /> : <span className="text-muted">–</span>} />
            <Stat label="Totalt" value={st.total != null ? <Delta n={st.total} /> : <span className="text-muted">–</span>} />
          </div>
        )}

        <Card className="p-4">
          <div className="flex items-baseline justify-between mb-2">
            <span className="font-semibold">Vikt över tid</span>
            {st.lowest && <span className="text-xs text-muted">Lägsta <Val v={fmt1(st.lowest.kg)} unit="kg" className="text-ink text-sm" /> · {shortDate(st.lowest.date)}</span>}
          </div>
          {ms.loading && !ms.data ? <Spinner /> : <WeightChart points={pts} />}
          {st.first && st.latest && pts.length > 1 && <div className="text-xs text-muted mt-1">Sedan {shortDate(st.first.date)}: {fmt1(st.first.kg)} → {fmt1(st.latest.kg)} kg · {pts.length} vägningar</div>}
          {ignored > 0 && <div className="text-xs text-muted mt-1">{ignored} orimligt värde ignoreras (vikt utanför {WEIGHT_MIN}–{WEIGHT_MAX} kg).</div>}
        </Card>

        <Measures days={days} />

        <SectionTitle right={gallery.length ? <span className="text-xs text-muted">{allPhotos.length} bilder</span> : undefined}>Progressbilder</SectionTitle>
        {!!urls.error && <ErrorBox error={urls.error} />}
        {gallery.length ? (
          <div className="flex flex-col gap-3">
            {gallery.map((d) => (
              <Card key={d.date} className="p-3">
                <div className="flex items-baseline justify-between px-1 mb-2">
                  <span className="font-medium">{dayLabel(d.date)}</span>
                  <span className="text-sm text-muted">{d.values.weight_kg != null && <Val v={fmt1(d.values.weight_kg)} unit="kg" className="text-ink" />}{d.values.waist_cm != null && <> · <Val v={fmt1(d.values.waist_cm)} unit="cm" /></>}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {d.photos.map((p) => {
                    const idx = allPhotos.findIndex((x) => x.id === p.id);
                    return (
                      <div key={p.id} className="relative">
                        <Thumb src={urls.data && p.storage_path in urls.data ? urls.data[p.storage_path] : urls.error ? null : undefined} alt={`${slotLabel(p.slot)} ${d.date}`} className="w-full aspect-[3/4] rounded-xl block" onClick={() => setView(idx)} />
                        <span className="absolute left-1.5 bottom-1.5 text-[10px] font-medium bg-black/60 rounded-full px-2 py-0.5 pointer-events-none">{slotLabel(p.slot)}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        ) : ms.data ? <Card><Empty>Inga progressbilder än. Lägg till via ”+ Mått & bilder”.</Empty></Card> : null}
        {view != null && <Lightbox items={lightItems} index={view} onClose={() => setView(null)} onDelete={async (i) => {
          if (!confirm('Ta bort bilden?')) return;
          try { await deletePhoto(allPhotos[i]); setView(null); ms.reload(); } catch (e) { setErr(e); }
        }} />}

        <SectionTitle>Historik</SectionTitle>
        <ErrorBox error={ms.error} />
        <Card className="divide-y divide-white/[.05] overflow-hidden">
          {history.map((d, i) => {
            const prevW = history.slice(i + 1).find((x) => x.values.weight_kg != null)?.values.weight_kg;
            const w = d.values.weight_kg;
            return (
              <div key={d.date} className="grid grid-cols-[1fr_auto_5.5rem_2.5rem] items-center pl-4 pr-1 min-h-14 gap-2">
                <span className="truncate">{dayLabel(d.date)}{d.photos.length > 0 && <span className="text-muted text-xs ml-1.5" title="Har bilder">📷{d.photos.length}</span>}</span>
                <span className="text-right text-sm">
                  {d.values.waist_cm != null && <Val v={fmt1(d.values.waist_cm)} unit="cm" className="text-muted mr-2" />}
                  {w != null && prevW != null && <Delta n={w - prevW} small />}
                </span>
                {w != null ? <Val v={fmt1(w)} unit="kg" className="text-right text-[17px] font-medium" /> : <span className="text-right text-sm text-muted">{Object.keys(d.values).length ? 'mått' : '–'}</span>}
                <button aria-label="Ta bort" className="press h-10 w-10 grid place-items-center rounded-full text-muted/70 active:bg-card2" onClick={async () => {
                  if (!confirm(`Ta bort allt för ${dayLabel(d.date)}${d.photos.length ? ` (inkl. ${d.photos.length} bilder)` : ''}?`)) return;
                  try { await deleteDay(d); } catch (e) { setErr(e); }
                  ms.reload();
                }}>✕</button>
              </div>
            );
          })}
          {ms.data && !days.length && <Empty>Inga vägningar än.</Empty>}
        </Card>
      </div>
    </div>
  );
}

function Measures({ days }: { days: Day[] }) {
  const rows = EXTRA.map((f) => {
    const vals = days.filter((d) => d.values[f.key] != null);
    const cur = vals.at(-1), prev = vals.at(-2), first = vals[0];
    return { f, cur, prev, first };
  }).filter((r) => r.cur);
  if (!rows.length) return null;
  return (
    <>
      <SectionTitle>Mått</SectionTitle>
      <Card className="divide-y divide-white/[.05] overflow-hidden">
        {rows.map(({ f, cur, prev, first }) => (
          <div key={f.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-3 px-4 min-h-14">
            <div className="min-w-0">
              <div className="font-medium">{f.label}</div>
              <div className="text-xs text-muted">{shortDate(cur!.date)}{first && first.date !== cur!.date ? ` · start ${fmt1(first.values[f.key]!)} (${shortDate(first.date)})` : ''}</div>
            </div>
            <span className="text-sm">{prev ? <Delta n={cur!.values[f.key]! - prev.values[f.key]!} unit={f.unit} small goodDown={f.down} /> : null}</span>
            <Val v={fmt1(cur!.values[f.key]!)} unit={f.unit} className="text-right text-[17px] font-medium w-20" />
          </div>
        ))}
      </Card>
    </>
  );
}

function PhotoPick({ label, file, onPick, existing }: { label: string; file?: File; onPick: (f: File | null) => void; existing: boolean }) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <div className="relative">
      <label className="press relative block w-full aspect-[3/4] rounded-xl border border-dashed border-line overflow-hidden cursor-pointer bg-white/[.02]">
        {url ? <img src={url} alt={label} className="absolute inset-0 w-full h-full object-cover" /> : (
          <span className="absolute inset-0 grid place-items-center text-center text-muted text-xs px-1">
            <span><span className="text-xl block">＋</span>{label}{existing && <span className="block text-[10px] mt-0.5">ersätter dagens</span>}</span>
          </span>
        )}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; }} />
      </label>
      {file && <button aria-label={`Ta bort ${label}`} className="absolute top-1 right-1 h-8 w-8 rounded-full bg-black/70 text-sm" onClick={() => onPick(null)}>✕</button>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <Card className="px-3 py-3 text-center"><div className="text-[11px] font-semibold uppercase tracking-[.08em] text-muted">{label}</div><div className="mt-1 text-lg font-medium">{value}</div></Card>;
}
function Delta({ n, small, unit = 'kg', goodDown = true }: { n: number; small?: boolean; unit?: string; goodDown?: boolean }) {
  const r = round1(n);
  const good = goodDown ? r < 0 : r > 0;
  const c = r === 0 ? 'text-muted' : good ? 'text-accent' : 'text-kcal';
  return <span className={`num whitespace-nowrap ${c} ${small ? 'text-xs' : ''}`}>{r > 0 ? '+' : r < 0 ? '−' : '±'}{Math.abs(r).toLocaleString('sv-SE', { minimumFractionDigits: 1 })}<span className="unit">{unit}</span></span>;
}
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${fmt1(Math.abs(n))} kg`;
