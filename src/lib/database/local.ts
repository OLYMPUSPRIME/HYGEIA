"use client";
import { createStore, del, get, set, type UseStore } from "idb-keyval";
import {
  DEFAULT_PREFERENCES,
  EMPTY_USER_DATA,
  type CollectionName,
  type Preferences,
  type UserData,
} from "@/types/health";
import { uid } from "@/lib/utils/misc";
import type { Repository } from "./repository";

const COLLECTIONS: CollectionName[] = [
  "weightEntries",
  "measurements",
  "dietPlans",
  "mealLogs",
  "prescriptions",
  "medications",
  "workouts",
  "notes",
  "imports",
];

/** Local / demo persistence: IndexedDB in this browser. Survives refreshes, not other devices. */
export class LocalRepository implements Repository {
  readonly mode = "local" as const;
  private store: UseStore;
  private docs: UseStore;
  private objectUrls = new Map<string, string>();

  constructor() {
    this.store = createStore("hygeia-v1", "records");
    this.docs = createStore("hygeia-v1-docs", "documents");
  }

  async load(): Promise<UserData> {
    const out: UserData = { ...EMPTY_USER_DATA };
    await Promise.all(
      COLLECTIONS.map(async (c) => {
        const v = await get(c, this.store);
        (out as unknown as Record<string, unknown>)[c] = Array.isArray(v) ? v : [];
      }),
    );
    out.preferences = { ...DEFAULT_PREFERENCES, ...((await get("preferences", this.store)) ?? {}) };
    return out;
  }

  async upsert<C extends CollectionName>(collection: C, items: UserData[C]): Promise<void> {
    const existing = ((await get(collection, this.store)) ?? []) as { id: string }[];
    const map = new Map(existing.map((x) => [x.id, x]));
    for (const it of items as { id: string; readOnly?: boolean }[]) {
      const { readOnly: _ro, ...clean } = it;
      map.set(it.id, clean);
    }
    await set(collection, [...map.values()], this.store);
  }

  async remove(collection: CollectionName, ids: string[]): Promise<void> {
    const existing = ((await get(collection, this.store)) ?? []) as { id: string }[];
    const drop = new Set(ids);
    await set(collection, existing.filter((x) => !drop.has(x.id)), this.store);
  }

  async savePreferences(prefs: Preferences): Promise<void> {
    await set("preferences", prefs, this.store);
  }

  async putDocument(file: File): Promise<string> {
    const path = `local/${uid("doc")}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    await set(path, file, this.docs);
    return path;
  }

  async getDocumentUrl(path: string): Promise<string | null> {
    if (this.objectUrls.has(path)) return this.objectUrls.get(path)!;
    const blob = (await get(path, this.docs)) as Blob | undefined;
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.objectUrls.set(path, url);
    return url;
  }

  async deleteDocument(path: string): Promise<void> {
    await del(path, this.docs);
  }
}
