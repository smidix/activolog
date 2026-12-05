import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type LightItem = { src: string | null; title?: string; sub?: string };

/** Fullscreen photo viewer: tap ✕ / backdrop or Esc to close, swipe or ←/→ to step. */
export function Lightbox({ items, index, onClose, onDelete }: { items: LightItem[]; index: number; onClose: () => void; onDelete?: (i: number) => void }) {
  const [i, setI] = useState(index);
  const [broken, setBroken] = useState<Record<number, boolean>>({});
  const touch = useRef<number | null>(null);
  const go = (d: number) => setI((x) => Math.min(items.length - 1, Math.max(0, x + d)));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', k);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = o; };
  });
  const it = items[i];
  if (!it) return null;
  const missing = !it.src || broken[i];
  return createPortal(
    <div className="fixed inset-0 z-[60] bg-black flex flex-col fade-in" role="dialog" aria-modal="true"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { if (touch.current == null) return; const dx = e.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
      <div className="flex items-center gap-2 px-3 pt-[max(env(safe-area-inset-top),12px)] pb-2">
        <div className="flex-1 min-w-0 pl-2">
          {it.title && <div className="font-semibold truncate">{it.title}</div>}
          {it.sub && <div className="text-xs text-muted truncate">{it.sub}</div>}
        </div>
        {items.length > 1 && <span className="text-xs text-muted num">{i + 1}/{items.length}</span>}
        {onDelete && <button className="press h-11 px-3 rounded-full text-sm text-danger" onClick={() => onDelete(i)}>Ta bort</button>}
        <button aria-label="Stäng" className="press h-11 w-11 grid place-items-center rounded-full bg-white/10 text-lg" onClick={onClose}>✕</button>
      </div>
      <div className="flex-1 min-h-0 relative grid place-items-center" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {missing ? <MissingPhoto big /> : <img key={it.src} src={it.src!} alt={it.title ?? ''} className="max-h-full max-w-full object-contain select-none" onError={() => setBroken((b) => ({ ...b, [i]: true }))} />}
        {i > 0 && <button aria-label="Föregående" className="press absolute left-2 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-black/50 text-2xl hidden sm:grid place-items-center" onClick={() => go(-1)}>‹</button>}
        {i < items.length - 1 && <button aria-label="Nästa" className="press absolute right-2 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-black/50 text-2xl hidden sm:grid place-items-center" onClick={() => go(1)}>›</button>}
      </div>
      <div className="pb-[max(env(safe-area-inset-bottom),12px)]" />
    </div>,
    document.body,
  );
}

export function MissingPhoto({ big }: { big?: boolean }) {
  return (
    <div className={`grid place-items-center text-center text-muted ${big ? 'p-8' : 'w-full h-full bg-white/[.04] p-1'}`}>
      <div>
        <svg width={big ? 40 : 22} height={big ? 40 : 22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="mx-auto opacity-70"><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M21 17l-5-5-9 7M3 3l18 18" strokeLinecap="round" /></svg>
        <div className={big ? 'mt-2 text-sm' : 'mt-1 text-[10px] leading-tight'}>Bild saknas</div>
      </div>
    </div>
  );
}

/** Thumbnail that degrades to the "missing" placeholder if the file 404s. */
/** `src` undefined = still loading, null = file missing. */
export function Thumb({ src, alt, className = '', onClick }: { src: string | null | undefined; alt: string; className?: string; onClick?: () => void }) {
  const [bad, setBad] = useState(false);
  return (
    <button type="button" onClick={onClick} className={`press relative overflow-hidden bg-white/[.04] ${className}`} aria-label={`Visa ${alt}`}>
      {src === undefined ? <span className="absolute inset-0 animate-pulse bg-white/[.05]" /> : !src || bad ? <MissingPhoto /> : <img src={src} alt={alt} loading="lazy" decoding="async" className="absolute inset-0 w-full h-full object-cover" onError={() => setBad(true)} />}
    </button>
  );
}
