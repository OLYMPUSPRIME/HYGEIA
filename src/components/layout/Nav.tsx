"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Cloud, HardDrive, LogOut, Plus } from "lucide-react";
import { NAV_ITEMS } from "./nav-items";
import { useHealth } from "@/lib/store/HealthProvider";
import { cn } from "@/lib/utils/misc";

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

export function ModeBadge({ compact }: { compact?: boolean }) {
  const { mode } = useHealth();
  const local = mode === "local";
  return (
    <span
      className="sticker"
      style={{ ["--st" as string]: local ? "var(--color-sun-soft)" : "var(--color-mint)" }}
      title={local ? "Demo / local mode: your entries are saved in this browser only (IndexedDB)." : "Production mode: synced to Supabase."}
    >
      {local ? <HardDrive size={13} /> : <Cloud size={13} />}
      {compact ? (local ? "Local" : "Synced") : local ? "Local mode · this browser" : "Synced · Supabase"}
    </span>
  );
}

export function TopNav({ siteLogin = false }: { siteLogin?: boolean }) {
  const path = usePathname();
  const { mode, signOut, status } = useHealth();
  return (
    <nav aria-label="Main" className="sticky top-0 z-50 border-b-[2.5px] border-ink bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-2.5 md:px-6">
        <Link href="/" className="group flex shrink-0 items-baseline gap-2 whitespace-nowrap" aria-label="HYGEIA home">
          <span className="display text-2xl font-extrabold tracking-tight transition-transform group-hover:-rotate-3">HYGEIA</span>
          <span className="hand hidden text-lg text-coral-deep sm:inline">elevate now</span>
        </Link>
        <ul className="ml-2 hidden flex-1 items-center gap-0.5 lg:flex xl:ml-4 xl:gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(path, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href} className="relative">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-sm font-bold transition-colors xl:px-3",
                    active ? "text-ink" : "text-ink-soft hover:text-ink",
                  )}
                >
                  <Icon size={16} strokeWidth={2.4} />
                  <span className="xl:hidden">{item.short}</span>
                  <span className="hidden xl:inline">{item.label}</span>
                </Link>
                {active && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-[14px_18px_12px_20px] border-2 border-ink"
                    style={{ background: item.soft, boxShadow: "2px 2px 0 var(--color-ink)" }}
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <div className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap">
          <span className="hidden 2xl:inline-flex">
            <ModeBadge />
          </span>
          <span className="2xl:hidden">
            <ModeBadge compact />
          </span>
          <Link href="/import" className="btn btn-sun btn-sm hidden sm:inline-flex" aria-current={path === "/import" ? "page" : undefined}>
            <Plus size={16} /> Add data
          </Link>
          {siteLogin && (
            <form
              action="/api/auth/logout"
              method="post"
              onSubmit={async (e) => {
                // Also end the Supabase session, then let the form post.
                if (mode !== "supabase") return;
                e.preventDefault();
                const form = e.currentTarget;
                await signOut().catch(() => {});
                form.submit();
              }}
            >
              <button type="submit" className="btn btn-ghost btn-sm" aria-label="Log out of HYGEIA" title="Log out">
                <LogOut size={16} />
                <span className="hidden xl:inline">Log out</span>
              </button>
            </form>
          )}
          {!siteLogin && mode === "supabase" && status === "ready" && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void signOut()} aria-label="Sign out">
              <LogOut size={16} />
            </button>
          )}
        </div>
      </div>
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main (mobile)"
      className="fixed inset-x-0 bottom-0 z-50 border-t-[2.5px] border-ink bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-6">
        {NAV_ITEMS.map((item) => {
          const active = isActive(path, item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-bold"
              >
                <span
                  className={cn("grid h-8 w-11 place-items-center rounded-[12px_14px_10px_16px] border-2 transition-all", active ? "-translate-y-0.5 -rotate-3 border-ink" : "border-transparent")}
                  style={{ background: active ? item.color : "transparent", boxShadow: active ? "2px 2px 0 var(--color-ink)" : "none" }}
                >
                  <Icon size={19} strokeWidth={2.4} />
                </span>
                <span className={active ? "text-ink" : "text-ink-soft"}>{item.short}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href="/import"
        aria-label="Add new health data"
        className="absolute -top-16 right-4 grid h-14 w-14 place-items-center rounded-full border-[2.5px] border-ink bg-sun shadow-[3px_3px_0_var(--color-ink)] transition-transform active:translate-y-0.5 sm:hidden"
      >
        <Plus size={26} strokeWidth={3} />
      </Link>
    </nav>
  );
}
