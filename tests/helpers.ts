import { readFileSync, readdirSync } from "node:fs";
import { buildSeed } from "../src/lib/seed/buildSeed.ts";

const dir = new URL("../data/", import.meta.url);

/** Reads a data file case-insensitively (the repo has `Body.md`). Read-only. */
export function dataFile(name: string) {
  const f = readdirSync(dir).find((e) => e.toLowerCase() === name.toLowerCase());
  if (!f) throw new Error(`data/${name} not found`);
  return { name: f, content: readFileSync(new URL(f, dir), "utf8") };
}

export function realSeed() {
  return buildSeed({ body: dataFile("body.md"), weight: dataFile("weight.md"), food: dataFile("food.md"), medi: dataFile("medi.md") });
}
