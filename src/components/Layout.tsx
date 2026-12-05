import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Toaster, haptic } from './ui';

const I = {
  idag: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z" />,
  mat: <><path d="M7 3v8a2 2 0 002 2v8" /><path d="M11 3v8a2 2 0 01-2 2" /><path d="M17 21V3c-2 1-3 4-3 8h3" /></>,
  gym: <><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" /></>,
  kropp: <><path d="M4 18l5-6 4 3 7-9" /><path d="M15 6h5v5" /></>,
};
const Icon = ({ d }: { d: ReactNode }) => <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{d}</svg>;

const tabs = [
  { to: '/', label: 'Idag', icon: I.idag, end: true },
  { to: '/mat', label: 'Mat', icon: I.mat },
  { to: '/gym', label: 'Gym', icon: I.gym },
  { to: '/kropp', label: 'Kropp', icon: I.kropp },
];

export function Shell() {
  return <div className="mx-auto max-w-[430px] min-h-dvh relative">
    <Outlet />
    <Toaster />
  </div>;
}

export function TabLayout() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const go = (to: string) => { haptic(8); setOpen(false); nav(to); };
  return (
    <>
      <main className="pb-36"><Outlet /></main>

      {open && (
        <div className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm fade-in" onClick={() => setOpen(false)}>
          <div className="absolute bottom-0 inset-x-0 mx-auto max-w-[430px] px-4 pb-[calc(env(safe-area-inset-bottom)+108px)] sheet-in" onClick={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-3 gap-3 stagger">
              {[
                { label: 'Mat', sub: 'Logga måltid', to: '/mat/ny', icon: I.mat, c: 'var(--color-kcal)' },
                { label: 'Pass', sub: 'Starta gympass', to: '/gym/start', icon: I.gym, c: 'var(--color-sky)' },
                { label: 'Vikt', sub: 'Väg in dig', to: '/kropp?ny=1', icon: I.kropp, c: 'var(--color-accent)' },
              ].map((a) => (
                <button key={a.label} onClick={() => go(a.to)} className="card press rounded-3xl py-5 flex flex-col items-center gap-2">
                  <span className="h-12 w-12 rounded-2xl grid place-items-center" style={{ color: a.c, background: `color-mix(in oklab, ${a.c} 16%, transparent)` }}><Icon d={a.icon} /></span>
                  <span className="font-semibold">{a.label}</span>
                  <span className="text-xs text-muted">{a.sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 inset-x-0 z-50 mx-auto max-w-[430px] pb-safe bg-bg/80 backdrop-blur-xl border-t border-white/[.06]">
        <div className="relative grid grid-cols-5 h-[68px] items-center">
          {tabs.slice(0, 2).map((t) => <Tab key={t.to} {...t} />)}
          <div className="grid place-items-center">
            <button onClick={() => { haptic(10); setOpen((o) => !o); }} aria-label="Lägg till"
              className={`h-[58px] w-[58px] -mt-7 rounded-full btn-primary grid place-items-center ring-4 ring-bg transition-transform duration-300 active:scale-90 ${open ? 'rotate-[135deg]' : ''}`}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </button>
          </div>
          {tabs.slice(2).map((t) => <Tab key={t.to} {...t} />)}
        </div>
      </nav>
    </>
  );
}

function Tab({ to, label, icon, end }: { to: string; label: string; icon: ReactNode; end?: boolean }) {
  return (
    <NavLink to={to} end={end} onClick={() => haptic(6)} className={({ isActive }) => `press relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${isActive ? 'text-ink' : 'text-muted'}`}>
      {({ isActive }) => <>
        <span className={`grid place-items-center h-8 w-12 rounded-full transition-colors ${isActive ? 'text-accent bg-accent/12' : ''}`}><Icon d={icon} /></span>{label}
      </>}
    </NavLink>
  );
}
