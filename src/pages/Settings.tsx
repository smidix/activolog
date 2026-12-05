import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { goals } from '../lib/store';
import { coachLast7 } from '../lib/coach/export';
import { Button, Card, ErrorBox, Header, toast } from '../components/ui';

export default function Settings() {
  const { user } = useAuth();
  const [g, setG] = useState(goals.get());
  const [saved, setSaved] = useState(false);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<unknown>(null);

  async function changePw() {
    setErr(null); setMsg('');
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) setErr(error); else { setMsg('Lösenordet är uppdaterat.'); setPw(''); }
  }
  async function copyCoach() {
    setErr(null); setMsg('');
    try { const s = await coachLast7(); await navigator.clipboard.writeText(JSON.stringify(s, null, 2)); setMsg('Senaste 7 dagarna kopierade som JSON.'); } catch (e) { setErr(e); }
  }

  return (
    <div>
      <Header title="Inställningar" back="/" />
      <div className="px-5 flex flex-col gap-3">
        <Card className="p-4">
          <div className="text-sm text-muted">Inloggad som</div>
          <div className="mt-1 truncate">{user?.email}</div>
        </Card>
        <Card className="p-4">
          <div className="font-medium mb-3">Dagliga mål</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-sm text-muted">Energi (kcal)<input className="field num text-ink" inputMode="numeric" value={g.kcal} onChange={(e) => setG({ ...g, kcal: Number(e.target.value) || 0 })} /></label>
            <label className="flex flex-col gap-1 text-sm text-muted">Protein (g)<input className="field num text-ink" inputMode="numeric" value={g.protein} onChange={(e) => setG({ ...g, protein: Number(e.target.value) || 0 })} /></label>
          </div>
          <Button full className="mt-3" variant="soft" onClick={() => { goals.set(g); setSaved(true); toast('Mål sparade', `${g.kcal} kcal · ${g.protein} g protein`); setTimeout(() => setSaved(false), 1500); }}>{saved ? 'Sparat ✓' : 'Spara mål'}</Button>
        </Card>
        <Card className="p-4">
          <div className="font-medium mb-3">Byt lösenord</div>
          <input className="field" type="password" autoComplete="new-password" placeholder="Nytt lösenord" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Button full className="mt-3" variant="soft" disabled={pw.length < 6} onClick={changePw}>Uppdatera</Button>
        </Card>
        <Card className="p-4">
          <div className="font-medium">Coach</div>
          <p className="text-sm text-muted mt-1">Din coach kan läsa sammanfattningar av mat, vikt och pass. Du kan också kopiera de senaste 7 dagarna.</p>
          <Button full className="mt-3" variant="soft" onClick={copyCoach}>Kopiera 7 dagar (JSON)</Button>
        </Card>
        {msg && <div className="rounded-2xl bg-teal/15 text-teal px-4 py-3 text-sm">{msg}</div>}
        <ErrorBox error={err} />
        <Card className="p-4 text-sm text-muted leading-relaxed">
          <div className="font-medium text-ink mb-1">Om näringsvärden</div>
          Alla livsmedel lagras per 100 g (eller 100 ml). Du loggar hur många gram du åt och appen räknar ut energi och makron.
          <div className="mt-3">Näringsdata: <a className="text-steel underline" href="https://www.livsmedelsverket.se/livsmedel-och-innehall/naringsamne/livsmedelsdatabasen" target="_blank" rel="noreferrer">Livsmedelsverkets livsmedelsdatabas</a>, licens CC BY 4.0. Förpackade varor: <a className="text-steel underline" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> (ODbL).</div>
          <div className="mt-3"><Link to="/install" className="text-steel underline">Installera appen på hemskärmen</Link></div>
        </Card>
        <Button variant="danger" onClick={() => supabase.auth.signOut()}>Logga ut</Button>
        <div className="h-4" />
      </div>
    </div>
  );
}
