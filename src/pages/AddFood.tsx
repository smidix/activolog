import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useUserId } from '../lib/auth';
import { addCatalog, catalog, catalogToFood, recentFoods, recentMeals, saveMeal, type CatalogItem, type TrayItem } from '../lib/db';
import { type Food, SLOTS, type Slot, fmtG, fmtK, per100FromRow, scale, slotForTime, sum } from '../lib/nutrition';
import { loadSlvIndex, searchSlv, slvFood, type SlvItem } from '../lib/slv';
import { offByBarcode } from '../lib/off';
import { favorites, lastGrams } from '../lib/store';
import { dayLabel, isoDate } from '../lib/date';
import { Button, Chips, Empty, ErrorBox, Header, Spinner, Stepper, Val, haptic, toast, useLoad } from '../components/ui';
import { BarcodeScanner } from '../components/Barcode';

const TABS = ['Senaste', 'Favoriter', 'Sök', 'Egen'] as const;
type Tab = (typeof TABS)[number];
const SRC: Record<Food['source'], string> = { slv: 'Livsmedelsverket', off: 'Open Food Facts', custom: 'Egen', history: 'Tidigare loggad' };

export default function AddFood() {
  const userId = useUserId();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const date = sp.get('d') || isoDate();
  const [tab, setTab] = useState<Tab>('Sök');
  const [tray, setTray] = useState<TrayItem[]>([]);
  const [slot, setSlot] = useState<Slot>((sp.get('slot') as Slot) || slotForTime());
  const [mealName, setMealName] = useState('');
  const [picked, setPicked] = useState<{ food: Food; grams: number; trayIndex?: number } | null>(null);
  const [review, setReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [opening, setOpening] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const photoUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);
  const [bump, setBump] = useState(0);

  const history = useLoad(() => recentFoods(), []);
  const cat = useLoad(() => catalog(), []);

  async function pick(f: Food | Promise<Food>, histGrams?: number) {
    setErr(null); setOpening(true);
    try {
      const food = await f;
      setPicked({ food, grams: lastGrams.get(food.key) ?? histGrams ?? 100 });
    } catch (e) { setErr(e); } finally { setOpening(false); }
  }

  function addPicked(): TrayItem[] {
    if (!picked || picked.grams <= 0) return tray;
    lastGrams.set(picked.food.key, picked.grams);
    haptic(10); setBump((b) => b + 1);
    const item = { food: picked.food, grams: picked.grams };
    const next = picked.trayIndex != null ? tray.map((t, i) => (i === picked.trayIndex ? item : t)) : [...tray, item];
    setTray(next); setPicked(null);
    return next;
  }

  async function save(items: TrayItem[]) {
    if (!items.length) return;
    setSaving(true); setErr(null);
    try {
      const res = await saveMeal(userId, { name: mealName.trim() || slot, date, items, photo });
      const tot = sum(items.map((t) => scale(t.food.per100, t.grams)));
      toast(`${mealName.trim() || slot} loggad`, res.photoError ? `Bilden kunde inte laddas upp (${res.photoError.message})` : `${fmtK(tot.kcal)} kcal · ${fmtG(tot.protein)} g protein`);
      nav(`/mat?d=${date}`, { replace: true });
    } catch (e) { setErr(e); setSaving(false); }
  }

  const trayTotal = sum(tray.map((t) => scale(t.food.per100, t.grams)));

  return (
    <div className="min-h-dvh flex flex-col">
      <Header title="Logga mat" back={() => nav(-1)} right={<span className="text-muted text-sm">{dayLabel(date)}</span>} />
      <div className="px-5"><Chips value={tab} options={TABS} onChange={setTab} /></div>
      <div className="px-5 mt-3"><ErrorBox error={err} /></div>
      <div className="flex-1 px-5 pt-3 pb-40">
        {tab === 'Sök' && <SearchTab catalogItems={cat.data ?? []} onPick={(f) => pick(f)} onPickSlv={(i) => pick(slvFood(i))} onBarcode={(c) => pick(offByBarcode(c))} />}
        {tab === 'Senaste' && <RecentTab foods={history.data} loading={history.loading} onPick={(f, g) => pick(f, g)} onReuse={(items, name) => { setTray(items); setMealName(name); setReview(true); }} />}
        {tab === 'Favoriter' && <FavTab onPick={(f) => pick(f)} />}
        {tab === 'Egen' && <CustomTab userId={userId} items={cat.data ?? []} onCreated={(c) => { cat.reload(); pick(catalogToFood(c)); }} onPick={(c) => pick(catalogToFood(c))} />}
        {opening && <Spinner label="Hämtar näringsvärden…" />}
      </div>

      {tray.length > 0 && !picked && !review && (
        <div className="fixed bottom-0 inset-x-0 mx-auto max-w-[430px] px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 bg-gradient-to-t from-bg via-bg to-transparent z-30">
          <button key={bump} onClick={() => setReview(true)} className="press bump w-full min-h-16 rounded-2xl btn-primary flex items-center px-4 gap-3 font-semibold">
            <span key={tray.length} className="pop h-9 min-w-9 px-2 rounded-full bg-black/80 text-accent grid place-items-center num text-sm">{tray.length}</span>
            <span className="flex-1 text-left">Granska och spara</span>
            <span className="num">{fmtK(trayTotal.kcal)}<span className="unit text-black/60!">kcal</span></span>
          </button>
        </div>
      )}

      {picked && (
        <Sheet onClose={() => setPicked(null)}>
          <GramsPanel picked={picked} setGrams={(g) => setPicked({ ...picked, grams: g })} slot={slot} setSlot={setSlot}
            onAdd={() => addPicked()} onSave={() => save(addPicked())} saving={saving} inTray={picked.trayIndex != null} trayCount={tray.length} />
        </Sheet>
      )}

      {review && (
        <Sheet onClose={() => setReview(false)}>
          <h2 className="text-lg font-semibold mb-3">Din måltid</h2>
          <div className="flex flex-col divide-y divide-line">
            {tray.map((t, i) => {
              const m = scale(t.food.per100, t.grams);
              return (
                <div key={i} className="flex items-center gap-3 py-3">
                  <button className="flex-1 text-left min-w-0" onClick={() => { setReview(false); setPicked({ food: t.food, grams: t.grams, trayIndex: i }); }}>
                    <div className="truncate">{t.food.name}</div>
                    <div className="text-sm text-muted num">{fmtG(t.grams)} {t.food.unit} · {fmtK(m.kcal)} kcal · <span className="text-accent">P {fmtG(m.protein)} g</span></div>
                  </button>
                  <button aria-label="Ta bort" className="h-11 w-11 rounded-full text-muted active:bg-card2" onClick={() => { const n = tray.filter((_, j) => j !== i); setTray(n); if (!n.length) setReview(false); }}>✕</button>
                </div>
              );
            })}
          </div>
          <MacroRow m={trayTotal} />
          <div className="mt-4"><Chips value={slot} options={SLOTS} onChange={setSlot} /></div>
          <input className="field mt-3" placeholder={`Namn (valfritt), t.ex. ”Kyckling och ris”`} value={mealName} onChange={(e) => setMealName(e.target.value)} />
          <div className="flex items-center gap-3 mt-3">
            {photoUrl && <img src={photoUrl} alt="Vald bild" className="h-14 w-14 rounded-xl object-cover" />}
            <label className="press flex-1 h-12 rounded-xl border border-line grid place-items-center text-sm text-steel cursor-pointer">
              {photo ? 'Byt bild' : '📷 Lägg till bild (valfritt)'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhoto(f); e.target.value = ''; }} />
            </label>
            {photo && <button aria-label="Ta bort bild" className="h-11 w-11 rounded-full text-muted active:bg-card2" onClick={() => setPhoto(null)}>✕</button>}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-4">
            <Button variant="soft" onClick={() => setReview(false)}>Lägg till mer</Button>
            <Button onClick={() => save(tray)} disabled={saving}>{saving ? 'Sparar…' : 'Spara'}</Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm fade-in" onClick={onClose}>
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-[430px] bg-card rounded-t-[30px] border-t border-white/10 shadow-[0_-20px_60px_-20px_rgba(0,0,0,.8)] px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+20px)] sheet-in max-h-[92dvh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded-full bg-line mb-4" />
        {children}
      </div>
    </div>
  );
}

function MacroRow({ m }: { m: { kcal: number; protein: number; carbs: number; fat: number; sugar: number } }) {
  const cell = (label: string, v: string, unit: string, color: string) => (
    <div className="rounded-2xl bg-card2 border border-white/[.04] py-3 px-1 text-center">
      <Val v={v} unit={unit} className="text-xl font-semibold" />
      <div className="flex items-center justify-center gap-1 text-[11px] text-muted mt-1"><span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />{label}</div>
    </div>
  );
  return (
    <div className="grid grid-cols-4 gap-2 mt-4">
      {cell('energi', fmtK(m.kcal), 'kcal', 'var(--color-kcal)')}
      {cell('protein', fmtG(m.protein), 'g', 'var(--color-accent)')}
      {cell('kolh.', fmtG(m.carbs), 'g', 'var(--color-carb)')}
      {cell('fett', fmtG(m.fat), 'g', 'var(--color-fat)')}
    </div>
  );
}

function GramsPanel({ picked, setGrams, slot, setSlot, onAdd, onSave, saving, inTray, trayCount }: {
  picked: { food: Food; grams: number }; setGrams: (g: number) => void; slot: Slot; setSlot: (s: Slot) => void;
  onAdd: () => void; onSave: () => void; saving: boolean; inTray: boolean; trayCount: number;
}) {
  const { food, grams } = picked;
  const [fav, setFav] = useState(favorites.has(food.key));
  const m = scale(food.per100, grams);
  return (
    <div>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-semibold leading-snug">{food.name}</h2>
          <div className="text-sm text-muted mt-1">{food.brand ? `${food.brand} · ` : ''}{SRC[food.source]}</div>
        </div>
        <button aria-label={fav ? 'Ta bort favorit' : 'Spara som favorit'} onClick={() => { haptic(8); setFav(favorites.toggle(food)); }}
          className={`press h-11 px-3 rounded-full border text-sm ${fav ? 'border-kcal/60 text-kcal bg-kcal/10' : 'border-line text-muted'}`}>{fav ? '★ Favorit' : '☆ Favorit'}</button>
      </div>
      <div className="mt-3 rounded-xl bg-white/[.03] px-3 py-2 text-[13px] text-muted num flex flex-wrap gap-x-3 gap-y-0.5"><span className="font-sans font-medium">Per 100 {food.unit}</span><span className="text-ink">{fmtK(food.per100.kcal)} kcal</span><span>P {fmtG(food.per100.protein)}</span><span>K {fmtG(food.per100.carbs)}</span><span>F {fmtG(food.per100.fat)}</span><span>socker {fmtG(food.per100.sugar)}</span></div>
      <div className="mt-5"><Stepper value={grams} onChange={setGrams} step={10} unit={food.unit} /></div>
      <div className="flex gap-2 mt-3">
        {[50, 100, 150, 200, 300].map((g) => (
          <button key={g} onClick={() => { haptic(6); setGrams(g); }} className={`press flex-1 h-10 rounded-xl text-sm num border transition-colors ${grams === g ? 'border-accent/70 bg-accent/10 text-accent font-semibold' : 'border-line text-muted'}`}>{g}</button>
        ))}
      </div>
      <MacroRow m={m} />
      {!inTray && <div className="mt-4"><Chips value={slot} options={SLOTS} onChange={setSlot} /></div>}
      <div className="grid grid-cols-2 gap-3 mt-5">
        <Button variant="soft" onClick={onAdd} disabled={grams <= 0}>{inTray ? 'Uppdatera' : 'Lägg till fler'}</Button>
        <Button onClick={onSave} disabled={grams <= 0 || saving}>{saving ? 'Sparar…' : trayCount > 0 && !inTray ? `Spara (${trayCount + 1})` : 'Spara'}</Button>
      </div>
    </div>
  );
}

function SearchTab({ catalogItems, onPick, onPickSlv, onBarcode }: { catalogItems: CatalogItem[]; onPick: (f: Food) => void; onPickSlv: (i: SlvItem) => void; onBarcode: (c: string) => void }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState<Awaited<ReturnType<typeof loadSlvIndex>> | null>(null);
  const [idxErr, setIdxErr] = useState<unknown>(null);
  const [scan, setScan] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { loadSlvIndex().then(setIdx, setIdxErr); input.current?.focus(); }, []);
  const results = useMemo(() => (idx && q.trim().length >= 2 ? searchSlv(idx, q) : []), [idx, q]);
  const own = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t.length >= 2 ? catalogItems.filter((c) => c.name.toLowerCase().includes(t)).slice(0, 6) : [];
  }, [catalogItems, q]);
  const isCode = /^\d{8,14}$/.test(q.trim());

  return (
    <div>
      <div className="flex gap-2">
        <input ref={input} className="field flex-1" type="search" enterKeyHint="search" placeholder="Sök livsmedel, t.ex. kyckling" value={q} onChange={(e) => setQ(e.target.value)} />
        <button onClick={() => { haptic(8); setScan(true); }} aria-label="Skanna streckkod eller QR-kod" className="press h-[50px] px-3.5 rounded-2xl btn-primary flex items-center gap-1.5 shrink-0 font-semibold text-sm">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" /></svg>
          Skanna
        </button>
      </div>
      {isCode && <Button variant="soft" full className="mt-2" onClick={() => onBarcode(q.trim())}>Slå upp streckkod {q.trim()}</Button>}
      {scan && <BarcodeScanner onCode={(c) => { setScan(false); onBarcode(c); }} onClose={() => setScan(false)} />}
      <ErrorBox error={idxErr} />
      {!idx && !idxErr && <Spinner label="Laddar Livsmedelsverkets databas…" />}
      {own.length > 0 && <Section title="Mina livsmedel">{own.map((c) => <Row key={c.id} title={c.name} sub={`${fmtK(c.kcal_per_100g)} kcal / 100 g · Egen`} onClick={() => onPick(catalogToFood(c))} />)}</Section>}
      {results.length > 0 && <Section title="Livsmedelsverket">{results.map((r) => <Row key={r.nummer} title={r.namn} sub="per 100 g ätlig del" onClick={() => onPickSlv(r)} />)}</Section>}
      {idx && q.trim().length >= 2 && !results.length && !own.length && !isCode && <Empty>Inget hittades. Prova ett annat ord, skanna streckkoden eller lägg in maten under Egen.</Empty>}
      {idx && q.trim().length < 2 && <>
        <button onClick={() => setScan(true)} className="press card w-full mt-4 rounded-2xl p-4 flex items-center gap-3 text-left">
          <span className="h-11 w-11 rounded-xl bg-accent/12 text-accent grid place-items-center shrink-0"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" /></svg></span>
          <span className="flex-1"><span className="block font-semibold">Skanna förpackningen</span><span className="block text-sm text-muted">Streckkod eller QR-kod med kameran – eller skriv siffrorna i sökfältet</span></span>
        </button>
        <p className="text-muted text-sm mt-4">{idx.length.toLocaleString('sv-SE')} livsmedel från Livsmedelsverket. Alla värden är per 100 g – du anger hur mycket du åt.</p>
      </>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mt-5"><div className="text-[13px] font-semibold uppercase tracking-[.08em] text-muted mb-1">{title}</div><div className="flex flex-col divide-y divide-white/[.05]">{children}</div></div>;
}
function Row({ title, sub, onClick, right }: { title: string; sub?: string; onClick: () => void; right?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="press flex items-center gap-3 py-3 min-h-14 text-left active:bg-white/[.04] -mx-2 px-2 rounded-xl">
      <div className="flex-1 min-w-0"><div className="truncate font-medium">{title}</div>{sub && <div className="text-sm text-muted num truncate">{sub}</div>}</div>
      {right ?? <span className="h-8 w-8 rounded-full bg-accent/12 text-accent grid place-items-center text-lg leading-none shrink-0">+</span>}
    </button>
  );
}

function RecentTab({ foods, loading, onPick, onReuse }: { foods: (Food & { lastGrams: number })[] | null; loading: boolean; onPick: (f: Food, g: number) => void; onReuse: (items: TrayItem[], name: string) => void }) {
  const meals = useLoad(() => recentMeals(12), []);
  const reusable = (meals.data ?? []).filter((m) => m.meal_ingredients.length > 0).filter((m, i, a) => a.findIndex((x) => (x.name ?? '') === (m.name ?? '') && x.meal_ingredients.length === m.meal_ingredients.length) === i).slice(0, 5);
  return (
    <div>
      {reusable.length > 0 && (
        <Section title="Återanvänd måltid">
          {reusable.map((m) => {
            const items: TrayItem[] = m.meal_ingredients.flatMap((i) => {
              const per100 = per100FromRow(i);
              return per100 ? [{ food: { key: `hist:${i.name.toLowerCase()}`, name: i.name, source: 'history' as const, per100, unit: 'g' as const }, grams: Number(i.grams) }] : [];
            });
            const kcal = m.meal_ingredients.reduce((a, i) => a + Number(i.kcal), 0);
            return <Row key={m.id} title={m.name || 'Måltid'} sub={`${m.meal_ingredients.map((i) => i.name).join(', ')} · ${fmtK(kcal)} kcal`} onClick={() => onReuse(items, m.name ?? '')} right={<span className="text-accent text-sm font-medium shrink-0">↻ Logga igen</span>} />;
          })}
        </Section>
      )}
      <Section title="Senaste livsmedel">
        {loading && <Spinner />}
        {foods?.slice(0, 30).map((f) => <Row key={f.key} title={f.name} sub={`${fmtG(f.lastGrams)} g senast · ${fmtK(f.per100.kcal)} kcal / 100 g`} onClick={() => onPick(f, f.lastGrams)} />)}
        {foods && !foods.length && <Empty>Inget loggat än.</Empty>}
      </Section>
    </div>
  );
}

function FavTab({ onPick }: { onPick: (f: Food) => void }) {
  const list = favorites.list();
  if (!list.length) return <Empty>Inga favoriter än. Tryck ☆ Favorit när du väljer ett livsmedel.</Empty>;
  return <Section title="Favoriter">{list.map((f) => <Row key={f.key} title={f.name} sub={`${fmtK(f.per100.kcal)} kcal / 100 ${f.unit} · ${SRC[f.source]}`} onClick={() => onPick(f)} />)}</Section>;
}

function CustomTab({ userId, items, onCreated, onPick }: { userId: string; items: CatalogItem[]; onCreated: (c: CatalogItem) => void; onPick: (c: CatalogItem) => void }) {
  const [f, setF] = useState({ name: '', kcal: '', protein: '', carbs: '', fat: '', sugar: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const n = (s: string) => Number(s.replace(',', '.')) || 0;
  const valid = f.name.trim() && f.kcal !== '';
  const macroKcal = n(f.protein) * 4 + n(f.carbs) * 4 + n(f.fat) * 9;
  const off = f.kcal !== '' && macroKcal > 0 && Math.abs(macroKcal - n(f.kcal)) > Math.max(25, n(f.kcal) * 0.2);
  async function submit() {
    setBusy(true); setErr(null);
    try {
      const c = await addCatalog(userId, { name: f.name.trim(), kcal_per_100g: n(f.kcal), protein_per_100g: n(f.protein), carbs_per_100g: n(f.carbs), fat_per_100g: n(f.fat), sugar_per_100g: n(f.sugar) });
      setF({ name: '', kcal: '', protein: '', carbs: '', fat: '', sugar: '' });
      onCreated(c);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }
  const num = (k: keyof typeof f, label: string) => (
    <label className="flex flex-col gap-1"><span className="text-sm text-muted">{label}</span>
      <input className="field num" inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder="0" /></label>
  );
  return (
    <div>
      <p className="text-sm text-muted">Skriv av näringsdeklarationen på förpackningen – kolumnen <b className="text-ink font-medium">per 100 g</b> (inte per portion).</p>
      <div className="flex flex-col gap-3 mt-3">
        <input className="field" placeholder="Namn, t.ex. Pågenlimpan" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          {num('kcal', 'Energi, kcal / 100 g')}{num('protein', 'Protein, g / 100 g')}
          {num('carbs', 'Kolhydrater, g / 100 g')}{num('fat', 'Fett, g / 100 g')}
          {num('sugar', 'varav socker, g / 100 g')}
        </div>
        {off && <div className="text-sm text-muted">Obs: makronas energi (≈{Math.round(macroKcal)} kcal) skiljer sig från angiven energi. Kontrollera att allt är per 100 g.</div>}
        <ErrorBox error={err} />
        <Button onClick={submit} disabled={!valid || busy}>{busy ? 'Sparar…' : 'Spara och välj'}</Button>
      </div>
      {items.length > 0 && <Section title="Mina livsmedel">{items.map((c) => <Row key={c.id} title={c.name} sub={`${fmtK(c.kcal_per_100g)} kcal · P ${fmtG(c.protein_per_100g)} g / 100 g`} onClick={() => onPick(c)} />)}</Section>}
    </div>
  );
}
