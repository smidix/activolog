import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { Button, ErrorBox } from '../components/ui';

type Mode = 'in' | 'up' | 'reset';

export default function Login() {
  const { user } = useAuth();
  const loc = useLocation();
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const [msg, setMsg] = useState('');
  if (user) return <Navigate to={(loc.state as { from?: string } | null)?.from || '/'} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null); setMsg('');
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Fel e-post eller lösenord' : error.message);
      } else if (mode === 'up') {
        const { error, data } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setMsg('Kolla din e-post för att bekräfta kontot.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/installningar` });
        if (error) throw error;
        setMsg('Vi har skickat en länk för att återställa lösenordet.');
      }
    } catch (e) { setErr(e); } finally { setBusy(false); }
  }

  return (
    <div className="min-h-dvh px-6 pt-safe flex flex-col">
      <div className="mt-20 mb-10">
        <img src="/favicon.svg" alt="" className="h-14 w-14 rounded-2xl mb-6" />
        <h1 className="text-3xl font-semibold tracking-tight">Activolog</h1>
        <p className="text-muted mt-2">Mat, gym och vikt. Kort och exakt.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input className="field" type="email" autoComplete="email" placeholder="E-post" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {mode !== 'reset' && <input className="field" type="password" autoComplete={mode === 'up' ? 'new-password' : 'current-password'} placeholder="Lösenord" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />}
        <ErrorBox error={err} />
        {msg && <div className="rounded-2xl bg-teal/15 text-teal px-4 py-3 text-sm">{msg}</div>}
        <Button type="submit" disabled={busy} full className="mt-2">{busy ? 'Vänta…' : mode === 'in' ? 'Logga in' : mode === 'up' ? 'Skapa konto' : 'Skicka länk'}</Button>
      </form>
      <div className="mt-6 flex flex-col items-center gap-1 text-[15px]">
        {mode !== 'in' && <Button variant="ghost" onClick={() => setMode('in')}>Har redan konto – logga in</Button>}
        {mode !== 'up' && <Button variant="ghost" onClick={() => setMode('up')}>Skapa nytt konto</Button>}
        {mode !== 'reset' && <Button variant="ghost" onClick={() => setMode('reset')}>Glömt lösenord?</Button>}
      </div>
    </div>
  );
}
