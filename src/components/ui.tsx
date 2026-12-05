import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Light haptic tick where supported (Android). iOS Safari ignores it silently. */
export function haptic(ms: number | number[] = 12) {
  try { (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.(ms); } catch { /* noop */ }
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger'; full?: boolean };
export function Button({ variant = 'primary', full, className = '', ...p }: BtnProps) {
  const v = {
    primary: 'btn-primary font-semibold',
    soft: 'bg-card2 text-ink border border-line active:bg-line font-medium',
    ghost: 'text-steel active:bg-card2',
    danger: 'text-danger border border-danger/30 bg-danger/5 active:bg-danger/10',
  }[variant];
  return <button {...p} className={`press min-h-12 px-5 rounded-2xl disabled:opacity-40 disabled:active:scale-100 ${v} ${full ? 'w-full' : ''} ${className}`} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card rounded-[26px] ${className}`}>{children}</div>;
}

export function Header({ title, back, right, sub }: { title: ReactNode; back?: string | (() => void); right?: ReactNode; sub?: ReactNode }) {
  const cls = '-ml-2 h-11 w-11 grid place-items-center rounded-full active:bg-card2 text-steel press shrink-0';
  return (
    <header className="pt-safe px-5 pb-3 flex items-center gap-2 sticky top-0 z-20 bg-bg/80 backdrop-blur-xl">
      {back && (typeof back === 'string'
        ? <Link to={back} aria-label="Tillbaka" className={cls}><Chevron /></Link>
        : <button onClick={back} aria-label="Tillbaka" className={cls}><Chevron /></button>)}
      <div className="flex-1 min-w-0">
        {sub && <div className="text-[13px] text-muted capitalize leading-tight">{sub}</div>}
        <h1 className="text-[26px] font-bold tracking-tight truncate leading-tight">{title}</h1>
      </div>
      {right}
    </header>
  );
}

const Chevron = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>;

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="flex items-baseline justify-between mt-4 mb-0.5 px-1"><span className="text-[13px] font-semibold uppercase tracking-[.08em] text-muted">{children}</span>{right}</div>;
}

export function Spinner({ label }: { label?: string }) {
  return <div className="flex items-center gap-3 text-muted py-8 justify-center"><span className="h-4 w-4 rounded-full border-2 border-accent/70 border-t-transparent animate-spin" />{label}</div>;
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="rounded-2xl border border-danger/40 bg-danger/10 text-danger px-4 py-3 text-sm rise-in">{error instanceof Error ? error.message : String(error)}</div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-muted text-[15px] py-6 text-center">{children}</div>;
}

/** Number + unit on a shared baseline, e.g. 82,4 kg. */
export function Val({ v, unit, className = '' }: { v: ReactNode; unit?: string; className?: string }) {
  return <span className={`num whitespace-nowrap ${className}`}>{v}{unit && <span className="unit">{unit}</span>}</span>;
}

/** Big centred numeric input with its unit hugging the number on the same baseline. */
export function BigNumberInput({ value, onChange, unit, inputRef, placeholder = '0', inputMode = 'decimal' }: {
  value: string; onChange: (v: string) => void; unit: string; inputRef?: React.Ref<HTMLInputElement>; placeholder?: string; inputMode?: 'decimal' | 'numeric';
}) {
  const len = Math.max(2, (value || placeholder).length);
  return (
    <label className="flex-1 h-[68px] rounded-2xl bg-card2 border border-line flex items-center justify-center focus-within:border-accent/60 transition-colors cursor-text">
      <span className="flex items-baseline">
        <input ref={inputRef} inputMode={inputMode} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()}
          style={{ width: `${len + 0.3}ch` }} className="num bg-transparent text-[36px] font-semibold text-right outline-none p-0 placeholder:text-muted/50" />
        <span className="text-muted text-lg font-medium ml-1.5">{unit}</span>
      </span>
    </label>
  );
}

const stepBtn = 'press h-[68px] w-16 rounded-2xl bg-card2 border border-line text-2xl text-steel active:bg-line shrink-0 grid place-items-center';
export function StepButton({ dir, onClick }: { dir: -1 | 1; onClick: () => void }) {
  return <button type="button" className={stepBtn} onClick={() => { haptic(8); onClick(); }} aria-label={dir < 0 ? 'Minska' : 'Öka'}>{dir < 0 ? '−' : '+'}</button>;
}

/** Large +/- stepper with a typed-in value in the middle. */
export function Stepper({ value, onChange, step = 10, unit = 'g', min = 0 }: { value: number; onChange: (n: number) => void; step?: number; unit?: string; min?: number }) {
  return (
    <div className="flex items-center gap-3">
      <StepButton dir={-1} onClick={() => onChange(Math.max(min, Math.round((value - step) / step) * step))} />
      <BigNumberInput inputMode="decimal" value={Number.isFinite(value) && value ? String(value) : ''} unit={unit}
        onChange={(s) => onChange(Math.max(min, Number(s.replace(',', '.')) || 0))} />
      <StepButton dir={1} onClick={() => onChange(Math.round((value + step) / step) * step)} />
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
      {options.map((o) => (
        <button key={o} type="button" onClick={() => { haptic(6); onChange(o); }}
          className={`press h-10 px-4 rounded-full text-[15px] whitespace-nowrap border transition-colors ${value === o ? 'bg-ink text-bg border-ink font-semibold' : 'border-line text-ink/90 bg-card/60 active:bg-card2'}`}>{o}</button>
      ))}
    </div>
  );
}

export function Bar({ value, max, color = 'var(--color-steel)', h = 'h-1.5' }: { value: number; max: number; color?: string; h?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div className={`${h} rounded-full bg-white/[.06] overflow-hidden`}><div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${pct}%`, background: color, boxShadow: pct > 0 ? `0 0 12px ${color}` : undefined }} /></div>;
}

/** Circular progress ring. */
export function Ring({ value, max, size = 132, stroke = 12, color = 'var(--color-accent)', children }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const over = max > 0 && value > max;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? 'var(--color-danger)' : color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)', filter: pct > 0 ? `drop-shadow(0 0 6px ${over ? 'var(--color-danger)' : color})` : undefined }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

/** Animates a number from its previous value to the new one. */
export function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = target;
    if (a === b) return;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms), e = 1 - Math.pow(1 - k, 3);
      setV(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = b; };
  }, [target, ms]);
  return v;
}

/* ---------- Toasts with a small celebratory burst ---------- */
type ToastMsg = { id: number; title: string; sub?: string };
let push: ((t: ToastMsg) => void) | null = null;
const pending: ToastMsg[] = [];
export function toast(title: string, sub?: string) {
  haptic([10, 40, 18]);
  const t = { id: Date.now() + Math.random(), title, sub };
  if (push) push(t); else pending.push(t);
}

export function Toaster() {
  const [list, setList] = useState<ToastMsg[]>([]);
  useEffect(() => {
    push = (t) => { setList((l) => [...l, t]); setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 2600); };
    pending.splice(0).forEach((t) => push!(t));
    return () => { push = null; };
  }, []);
  return (
    <div className="fixed top-0 inset-x-0 z-[60] mx-auto max-w-[430px] px-4 pt-[calc(env(safe-area-inset-top)+10px)] flex flex-col gap-2 pointer-events-none">
      {list.map((t) => (
        <div key={t.id} className="toast-in self-center flex items-center gap-3 rounded-full bg-card2/95 backdrop-blur-xl border border-accent/30 pl-2 pr-5 py-2 shadow-[0_12px_40px_-10px_rgba(94,230,184,.45)]">
          <span className="relative h-9 w-9 rounded-full btn-primary grid place-items-center pop">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            <Sparks />
          </span>
          <span className="flex flex-col leading-tight"><span className="font-semibold text-[15px]">{t.title}</span>{t.sub && <span className="text-xs text-muted num">{t.sub}</span>}</span>
        </div>
      ))}
    </div>
  );
}

const SPARK_COLORS = ['#7CF0C8', '#6CB8FF', '#FFB35C', '#F59AC0', '#9AA8FF'];
export function Sparks({ n = 10 }: { n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, d = 22 + (i % 3) * 7;
    return <span key={i} className="spark left-1/2 top-1/2 -ml-[3px] -mt-[3px]" style={{ background: SPARK_COLORS[i % SPARK_COLORS.length], ['--dx' as string]: `${Math.cos(a) * d}px`, ['--dy' as string]: `${Math.sin(a) * d}px` }} />;
  })}</>;
}

/** Tiny data hook: runs loader, exposes data/error/reload. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    loader().then((data) => setState({ data, error: null, loading: false }), (error) => setState({ data: null, error, loading: false }));
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run };
}
