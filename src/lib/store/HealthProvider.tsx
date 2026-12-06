"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  EMPTY_USER_DATA,
  type CollectionName,
  type Preferences,
  type SeedData,
  type UserData,
} from "@/types/health";
import type { Repository } from "@/lib/database/repository";
import { isSupabaseConfigured } from "@/lib/database/repository";
import { mergeData, weightStats, type AllData, type WeightStats } from "@/lib/derive";
import { todayISO } from "@/lib/utils/dates";

type Status = "loading" | "ready" | "auth" | "error";

interface Toast {
  id: number;
  message: string;
  tone: "success" | "error" | "info";
}

export interface HealthContextValue {
  status: Status;
  error: string | null;
  mode: "local" | "supabase";
  seed: SeedData;
  user: UserData;
  all: AllData;
  ws: WeightStats;
  today: string;
  upsert: <C extends CollectionName>(collection: C, items: UserData[C]) => Promise<void>;
  remove: (collection: CollectionName, ids: string[]) => Promise<void>;
  setPreferences: (patch: Partial<Preferences>) => Promise<void>;
  putDocument: (file: File) => Promise<string>;
  getDocumentUrl: (path: string) => Promise<string | null>;
  toast: (message: string, tone?: Toast["tone"]) => void;
  signOut: () => Promise<void>;
  reload: () => Promise<void>;
}

const HealthContext = createContext<HealthContextValue | null>(null);

export function useHealth(): HealthContextValue {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error("useHealth must be used inside <HealthProvider>");
  return ctx;
}

function mergeById<T extends { id: string }>(list: T[], items: T[]): T[] {
  const map = new Map(list.map((x) => [x.id, x]));
  for (const it of items) map.set(it.id, it);
  return [...map.values()];
}

export function HealthProvider({ seed, children }: { seed: SeedData; children: ReactNode }) {
  const mode = isSupabaseConfigured() ? "supabase" : "local";
  const repoRef = useRef<Repository | null>(null);
  const [user, setUser] = useState<UserData>(EMPTY_USER_DATA);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [today, setToday] = useState<string>(() => seed.generatedAt.slice(0, 10));

  const toast = useCallback((message: string, tone: Toast["tone"] = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const getRepo = useCallback(async (): Promise<Repository> => {
    if (repoRef.current) return repoRef.current;
    if (mode === "supabase") {
      const { SupabaseRepository } = await import("@/lib/database/supabase");
      repoRef.current = new SupabaseRepository();
    } else {
      const { LocalRepository } = await import("@/lib/database/local");
      repoRef.current = new LocalRepository();
    }
    return repoRef.current;
  }, [mode]);

  const reload = useCallback(async () => {
    try {
      setToday(todayISO());
      if (mode === "supabase") {
        const { getSupabase } = await import("@/lib/database/supabase");
        const { data } = await getSupabase().auth.getSession();
        if (!data.session) {
          setStatus("auth");
          return;
        }
      }
      const repo = await getRepo();
      setUser(await repo.load());
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, [getRepo, mode]);

  useEffect(() => {
    void reload();
    if (mode !== "supabase") return;
    let unsub: (() => void) | undefined;
    void import("@/lib/database/supabase").then(({ getSupabase }) => {
      const { data } = getSupabase().auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT") void reload();
      });
      unsub = () => data.subscription.unsubscribe();
    });
    return () => unsub?.();
  }, [reload, mode]);

  const upsert = useCallback(
    async <C extends CollectionName>(collection: C, items: UserData[C]) => {
      const clean = (items as { readOnly?: boolean }[]).filter((x) => !x.readOnly) as UserData[C];
      if (!clean.length) return;
      const repo = await getRepo();
      await repo.upsert(collection, clean);
      setUser((u) => ({ ...u, [collection]: mergeById(u[collection] as { id: string }[], clean as { id: string }[]) }));
    },
    [getRepo],
  );

  const remove = useCallback(
    async (collection: CollectionName, ids: string[]) => {
      const repo = await getRepo();
      await repo.remove(collection, ids);
      const drop = new Set(ids);
      setUser((u) => ({ ...u, [collection]: (u[collection] as { id: string }[]).filter((x) => !drop.has(x.id)) }));
    },
    [getRepo],
  );

  const setPreferences = useCallback(
    async (patch: Partial<Preferences>) => {
      const repo = await getRepo();
      const next: Preferences = { ...user.preferences, ...patch };
      await repo.savePreferences(next);
      setUser((u) => ({ ...u, preferences: { ...u.preferences, ...patch } }));
    },
    [getRepo, user.preferences],
  );

  const putDocument = useCallback(async (file: File) => (await getRepo()).putDocument(file), [getRepo]);
  const getDocumentUrl = useCallback(async (path: string) => (await getRepo()).getDocumentUrl(path), [getRepo]);

  const signOut = useCallback(async () => {
    if (mode !== "supabase") return;
    const { getSupabase } = await import("@/lib/database/supabase");
    await getSupabase().auth.signOut();
    setUser(EMPTY_USER_DATA);
    setStatus("auth");
  }, [mode]);

  const all = useMemo(() => mergeData(seed, user, today), [seed, user, today]);
  const ws = useMemo(() => weightStats(all.weightEntries, all.goalWeightKg), [all]);

  const value: HealthContextValue = {
    status,
    error,
    mode,
    seed,
    user,
    all,
    ws,
    today,
    upsert,
    remove,
    setPreferences,
    putDocument,
    getDocumentUrl,
    toast,
    signOut,
    reload,
  };

  return (
    <HealthContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            {t.tone === "success" ? "✓ " : t.tone === "error" ? "⚠ " : "✎ "}
            {t.message}
          </div>
        ))}
      </div>
    </HealthContext.Provider>
  );
}
