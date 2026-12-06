import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import type { SeedData } from "@/types/health";
import { buildSeed } from "./buildSeed";

const DATA_DIR = path.join(process.cwd(), "data");

/** Case-insensitive lookup — the repo has "Body.md" and Vercel's filesystem is case-sensitive. */
async function readDataFile(wanted: string): Promise<{ name: string; content: string | null }> {
  try {
    const entries = await readdir(DATA_DIR);
    const hit = entries.find((e) => e.toLowerCase() === wanted.toLowerCase());
    if (!hit) return { name: wanted, content: null };
    return { name: hit, content: await readFile(path.join(DATA_DIR, hit), "utf8") };
  } catch {
    return { name: wanted, content: null };
  }
}

/**
 * HYGEIA_SEED=off leaves the history files out of the rendered pages entirely — use it for any
 * deployment reachable by others, because seed data is embedded in the (static) HTML.
 */
export const seedEnabled = () => (process.env.HYGEIA_SEED ?? "on").toLowerCase() !== "off";

/** Reads data/*.md (never writes to them) and parses them into seed records. */
export const loadSeed = cache(async (): Promise<SeedData> => {
  if (!seedEnabled()) {
    const off = (name: string) => ({ name, content: null });
    const empty = buildSeed({ body: off("Body.md"), weight: off("weight.md"), food: off("food.md"), medi: off("medi.md") });
    return {
      ...empty,
      notices: [{ file: "HYGEIA_SEED=off", message: "History files are not bundled with this deployment. Import them from “Add data” to store them in your account." }],
    };
  }
  const [body, weight, food, medi] = await Promise.all([
    readDataFile("body.md"),
    readDataFile("weight.md"),
    readDataFile("food.md"),
    readDataFile("medi.md"),
  ]);
  return buildSeed({ body, weight, food, medi });
});
