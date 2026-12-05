import { useEffect, useRef, useState, type FormEvent } from 'react';
import { haptic } from './ui';

type Detected = { rawValue: string; format?: string };
type Detector = { detect: (src: CanvasImageSource) => Promise<Detected[]> };
type DetectorCtor = { new (o?: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };
const WANTED = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'];

const hasDetector = () => typeof window !== 'undefined' && 'BarcodeDetector' in window;
/** Camera is usable when we are on https/localhost and getUserMedia exists (iOS Safari 14.3+, Android Chrome). */
export const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && (typeof window === 'undefined' || window.isSecureContext);

/** Pull a product barcode (EAN/UPC digits) out of whatever was scanned: plain barcode, or a QR with a URL/text containing one. */
export function extractCode(raw: string): string | null {
  const t = raw.trim();
  if (/^\d{8,14}$/.test(t)) return t;
  const m = t.match(/(?:^|[^\d])(\d{8,14})(?:[^\d]|$)/);
  return m ? m[1] : null;
}

type Status = 'starting' | 'scanning' | 'found' | 'denied' | 'nocamera' | 'error';

/**
 * Full-screen camera scanner for EAN/UPC barcodes and QR codes.
 * Uses the native BarcodeDetector when present (Android Chrome), otherwise ZXing (iOS Safari, Firefox, desktop).
 * Typed entry is always available at the bottom.
 */
export function BarcodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>('starting');
  const [hint, setHint] = useState('');
  const [torch, setTorch] = useState<null | boolean>(null);
  const [typed, setTyped] = useState('');
  const [attempt, setAttempt] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const cb = useRef(onCode); cb.current = onCode;

  useEffect(() => {
    if (!canUseCamera()) { setStatus('nocamera'); return; }
    let stopped = false, stopZx: (() => void) | null = null, timer = 0;
    setStatus('starting'); setHint('');

    const handle = (raw: string) => {
      if (stopped) return false;
      const code = extractCode(raw);
      if (!code) { setHint('Koden innehåller ingen streckkod för livsmedel. Prova streckkoden på förpackningen.'); return false; }
      stopped = true; setStatus('found'); haptic([15, 30, 25]);
      setTimeout(() => cb.current(code), 280);
      return true;
    };

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0];
        try {
          const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean; focusMode?: string[] };
          if (caps?.torch) setTorch(false);
          if (caps?.focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
        } catch { /* optional */ }
        const v = video.current!;
        v.srcObject = stream; v.setAttribute('playsinline', 'true'); v.muted = true;
        await v.play().catch(() => {});
        setStatus('scanning');

        // 1) Native BarcodeDetector
        let native: Detector | null = null;
        if (hasDetector()) {
          try {
            const BD = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
            const sup = (await BD.getSupportedFormats?.()) ?? WANTED;
            const formats = WANTED.filter((f) => sup.includes(f));
            if (formats.length) native = new BD({ formats });
          } catch { native = null; }
        }
        if (native) {
          const loop = async () => {
            if (stopped) return;
            if (v.readyState >= 2) {
              const r = await native!.detect(v).catch(() => [] as Detected[]);
              for (const c of r) if (c.rawValue && handle(c.rawValue)) return;
            }
            timer = window.setTimeout(loop, 120);
          };
          loop();
          return;
        }

        // 2) ZXing fallback (lazy-loaded, ~100 kB)
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        if (stopped) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.QR_CODE]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120, delayBetweenScanSuccess: 400 });
        const controls = await reader.decodeFromStream(stream, v, (res) => { if (res && handle(res.getText())) controls.stop(); });
        stopZx = () => controls.stop();
        if (stopped) controls.stop();
      } catch (e) {
        if (stopped) return;
        const name = (e as { name?: string })?.name;
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'nocamera' : 'error');
      }
    })();

    return () => {
      stopped = true; clearTimeout(timer); stopZx?.();
      streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
    };
  }, [attempt]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0]; if (!track || torch == null) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  }
  function submitTyped(e: FormEvent) {
    e.preventDefault();
    const c = extractCode(typed) ?? typed.replace(/\D/g, '');
    if (c.length >= 6) onCode(c);
  }

  const msg: Record<Status, string> = {
    starting: 'Startar kameran… Tillåt kameraåtkomst om du får frågan.',
    scanning: 'Rikta kameran mot streckkoden eller QR-koden',
    found: 'Hittad!',
    denied: 'Kameran är blockerad. Tillåt kamera för den här sidan i webbläsarens inställningar (iPhone: Inställningar › Safari › Kamera, eller aA-menyn i adressfältet). Du kan också skriva in koden nedan.',
    nocamera: 'Ingen kamera hittades i den här webbläsaren. Skriv in siffrorna under streckkoden nedan.',
    error: 'Kunde inte starta kameran. Försök igen eller skriv in koden nedan.',
  };
  const live = status === 'scanning' || status === 'starting' || status === 'found';

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col fade-in">
      <video ref={video} className="absolute inset-0 h-full w-full object-cover" playsInline muted autoPlay />
      {/* viewfinder */}
      {live && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-black/45" style={{ clipPath: 'polygon(0 0,100% 0,100% 100%,0 100%,0 30%,8% 30%,8% 58%,92% 58%,92% 30%,0 30%)' }} />
          <div className={`absolute left-[8%] right-[8%] top-[30%] h-[28%] rounded-3xl border-2 transition-all duration-300 ${status === 'found' ? 'border-accent shadow-[0_0_0_6px_rgba(94,230,184,.25),0_0_40px_rgba(94,230,184,.6)] scale-[1.02]' : 'border-white/80'}`}>
            {status === 'scanning' && <div className="scanline absolute inset-x-4 h-0.5 rounded-full bg-accent shadow-[0_0_12px_2px_rgba(94,230,184,.8)]" />}
            {status === 'found' && <div className="absolute inset-0 grid place-items-center"><span className="pop h-14 w-14 rounded-full btn-primary grid place-items-center text-2xl font-bold">✓</span></div>}
          </div>
        </div>
      )}

      <div className="relative pt-safe px-4 flex items-center gap-2">
        <button onClick={onClose} aria-label="Stäng" className="press h-11 w-11 rounded-full bg-black/50 backdrop-blur text-white grid place-items-center text-lg">✕</button>
        <div className="flex-1 text-center text-white font-semibold">Skanna</div>
        {torch != null ? <button onClick={toggleTorch} aria-label="Ficklampa" className={`press h-11 w-11 rounded-full backdrop-blur grid place-items-center ${torch ? 'bg-kcal text-black' : 'bg-black/50 text-white'}`}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h12l-2 6H8z" /><path d="M8 8v12a2 2 0 002 2h4a2 2 0 002-2V8" /><path d="M12 12v3" /></svg>
        </button> : <span className="w-11" />}
      </div>

      <div className="relative mt-auto px-4 pb-[calc(env(safe-area-inset-bottom)+16px)] flex flex-col gap-3">
        <div className={`rounded-2xl px-4 py-3 text-sm text-center backdrop-blur-xl ${live ? 'bg-black/55 text-white' : 'bg-card text-ink border border-line'}`}>
          {msg[status]}
          {hint && status === 'scanning' && <div className="text-kcal mt-1">{hint}</div>}
          {(status === 'denied' || status === 'error') && <button onClick={() => setAttempt((a) => a + 1)} className="press mt-2 h-10 px-4 rounded-xl bg-white/10 text-white font-medium">Försök igen</button>}
        </div>
        <form onSubmit={submitTyped} className="flex gap-2 rounded-2xl bg-card/90 backdrop-blur-xl border border-line p-2">
          <input className="field flex-1 num min-h-12!" inputMode="numeric" enterKeyHint="search" placeholder="Eller skriv streckkoden" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus={!live} />
          <button type="submit" disabled={typed.replace(/\D/g, '').length < 6} className="press btn-primary px-5 rounded-2xl font-semibold disabled:opacity-40">Hämta</button>
        </form>
      </div>
    </div>
  );
}
export { hasDetector };
