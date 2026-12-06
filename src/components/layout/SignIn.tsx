"use client";
import { useState } from "react";
import { Card } from "@/components/ui/Primitives";
import { Sparkle } from "@/components/doodles/Decor";

/** Supabase email sign-in (production mode only). Data is protected per-user by RLS. */
export function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { getSupabase } = await import("@/lib/database/supabase");
    const { error } = await getSupabase().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMsg(error.message);
  }

  async function magicLink() {
    if (!email) return setMsg("Enter your email first.");
    setBusy(true);
    const { getSupabase } = await import("@/lib/database/supabase");
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
    });
    setBusy(false);
    setMsg(error ? error.message : "Check your inbox for a sign-in link ✉️");
  }

  return (
    <div className="mx-auto my-12 max-w-md">
      <Card tape="var(--color-mint)" className="relative">
        <Sparkle size={36} className="absolute -right-4 -top-4" />
        <h1 className="display text-4xl font-extrabold uppercase">Open your journal</h1>
        <p className="mt-2 text-ink-soft">This HYGEIA is synced to Supabase. Sign in to see your records.</p>
        <form onSubmit={withPassword} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {msg && <p className="notice" role="alert">{msg}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="btn btn-primary" disabled={busy || !password}>Sign in</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void magicLink()}>
              Email me a link
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
