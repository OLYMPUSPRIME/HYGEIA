import type { CollectionName, Preferences, UserData } from "@/types/health";

export type PersistenceMode = "local" | "supabase";

/**
 * Storage-agnostic persistence contract. The UI only talks to this interface,
 * so local (IndexedDB) and production (Supabase) modes behave identically.
 * Records parsed from /data/*.md are never written through it.
 */
export interface Repository {
  readonly mode: PersistenceMode;
  load(): Promise<UserData>;
  upsert<C extends CollectionName>(collection: C, items: UserData[C]): Promise<void>;
  remove(collection: CollectionName, ids: string[]): Promise<void>;
  savePreferences(prefs: Preferences): Promise<void>;
  /** Store an original upload (prescription PDF / image). Returns its storage path. */
  putDocument(file: File): Promise<string>;
  /** A URL to view / download a stored document (object URL or signed URL). */
  getDocumentUrl(path: string): Promise<string | null>;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
