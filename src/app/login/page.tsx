import type { Metadata } from "next";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { authConfig, safeNext } from "@/lib/auth/session";
import { Heart, Sparkle, Squiggle, Star } from "@/components/doodles/Decor";

export const metadata: Metadata = { title: "Log in" };

/** Rendered per request (it reads ?error / ?next). Contains no health data. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  const enabled = authConfig() !== null;
  const next = safeNext(sp.next);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-12">
      <Star size={46} className="absolute left-[12%] top-[14%] hidden sm:block" />
      <Sparkle size={34} className="absolute right-[14%] top-[20%]" />
      <Squiggle className="absolute bottom-[12%] left-[10%] hidden w-40 sm:block" />

      <div className="w-full max-w-md">
        <p className="hand text-center text-2xl text-ink-soft">my health journal</p>
        <h1 className="display text-center text-6xl font-extrabold tracking-tight">HYGEIA</h1>
        <p className="mx-auto mt-2 w-fit -rotate-2 rounded-lg border-[2.5px] border-ink bg-coral px-4 py-1 text-sm font-extrabold uppercase tracking-[0.3em] shadow-[3px_3px_0_var(--color-ink)]">
          Elevate now
        </p>

        <div className="sketch tape relative mt-10 p-6 sm:p-8">
          {enabled ? (
            <form action="/api/auth/login" method="post" className="space-y-5">
              <input type="hidden" name="next" value={next} />
              <div>
                <h2 className="display text-2xl font-extrabold">Log in</h2>
                <p className="text-sm text-ink-soft">This journal is private. Sign in to open it.</p>
              </div>
              {sp.error && (
                <p className="notice" role="alert">
                  That username and password didn’t match. Try again.
                </p>
              )}
              <div>
                <label className="label" htmlFor="username">Username</label>
                <input id="username" name="username" className="field" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
              </div>
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input id="password" name="password" type="password" className="field" autoComplete="current-password" required />
              </div>
              <button type="submit" className="btn btn-primary w-full justify-center">
                <LogIn size={18} /> Open my journal
              </button>
              <p className="text-center text-xs text-ink-mute">You’ll stay signed in on this device for 30 days.</p>
            </form>
          ) : (
            <div className="space-y-4 text-center">
              <h2 className="display text-2xl font-extrabold">Login isn’t switched on</h2>
              <p className="text-sm text-ink-soft">
                Set <code>HYGEIA_LOGIN_PASSWORD</code> (and optionally <code>HYGEIA_LOGIN_USER</code>, <code>HYGEIA_AUTH_SECRET</code>) to require a login. Until then the journal is open.
              </p>
              <Link href="/" className="btn btn-sun">Go to the journal</Link>
            </div>
          )}
        </div>

        <p className="mt-8 flex items-center justify-center gap-2 text-sm text-ink-soft">
          <Heart size={18} /> A healthier you. A brighter tomorrow.
        </p>
      </div>
    </main>
  );
}
