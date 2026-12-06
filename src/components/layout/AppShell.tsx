"use client";
import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { BottomNav, TopNav } from "./Nav";
import { useHealth } from "@/lib/store/HealthProvider";
import { DoodleLoader } from "@/components/ui/DoodleLoader";
import { SignIn } from "./SignIn";
import { Footer } from "./Footer";

export function AppShell({ children, siteLogin = false }: { children: ReactNode; siteLogin?: boolean }) {
  const { status, error, reload } = useHealth();
  return (
    <MotionConfig reducedMotion="user">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-lg focus:bg-sun focus:px-4 focus:py-2 focus:font-bold">
        Skip to content
      </a>
      <TopNav siteLogin={siteLogin} />
      <main id="main" className="mx-auto max-w-7xl px-4 pb-32 md:px-6 lg:pb-16">
        {status === "loading" && <DoodleLoader />}
        {status === "auth" && <SignIn />}
        {status === "error" && (
          <div className="sketch mx-auto my-16 max-w-lg p-6 text-center">
            <p className="display text-2xl font-extrabold">The journal wouldn’t open</p>
            <p className="mt-2 text-ink-soft">{error}</p>
            <button type="button" className="btn btn-sun mt-4" onClick={() => void reload()}>
              Try again
            </button>
          </div>
        )}
        {status === "ready" && children}
      </main>
      <Footer />
      <BottomNav />
    </MotionConfig>
  );
}
