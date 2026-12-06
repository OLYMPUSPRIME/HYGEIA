"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import { useHealth } from "@/lib/store/HealthProvider";
import { historyEvents } from "@/lib/derive";
import { todayISO } from "@/lib/utils/dates";
import { cn, uid } from "@/lib/utils/misc";
import type { HealthNote, HistoryCategory } from "@/types/health";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Primitives";
import { Notebook } from "@/components/doodles/Illustrations";

const CATS: { key: HistoryCategory; label: string; color: string; emoji: string }[] = [
  { key: "diet", label: "Diet", color: "var(--color-coral)", emoji: "🥗" },
  { key: "body", label: "Body", color: "var(--color-sky)", emoji: "📏" },
  { key: "medication", label: "Medication", color: "var(--color-lavender)", emoji: "💊" },
  { key: "fitness", label: "Fitness", color: "var(--color-sun)", emoji: "🏋️" },
  { key: "general", label: "General health", color: "var(--color-mint)", emoji: "🩺" },
];

export function HistoryView() {
  const { all, ws } = useHealth();
  const [active, setActive] = useState<Set<HistoryCategory>>(new Set(CATS.map((c) => c.key)));
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const events = useMemo(() => historyEvents(all, ws), [all, ws]);
  const shown = events.filter(
    (e) => active.has(e.category) && (!q || `${e.title} ${e.body} ${e.source}`.toLowerCase().includes(q.toLowerCase())),
  );

  // group by month label
  const groups = useMemo(() => {
    const out: { key: string; label: string; items: typeof shown }[] = [];
    for (const e of shown) {
      const key = e.date ? e.date.slice(0, 7) : "undated";
      const label = e.date
        ? new Date(`${key}-15T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
        : "Undated records";
      const g = out.find((x) => x.key === key);
      if (g) g.items.push(e);
      else out.push({ key, label, items: [e] });
    }
    return out;
  }, [shown]);

  const toggle = (k: HistoryCategory) =>
    setActive((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <div>
      <PageHeader
        eyebrow="🩺 Health history"
        title="My Health Story"
        subtitle="Every milestone, change and note — dated and sourced."
        color="var(--color-mint)"
        annotation={`${events.length} events from ${all.files.filter((f) => f.found).length} history files + your entries`}
        illustration={<Notebook className="w-full" />}
      >
        <button type="button" className="btn btn-mint" onClick={() => setAdding(true)}><Plus size={18} /> Add a health note</button>
      </PageHeader>

      <div className="sticky top-[62px] z-30 -mx-4 mb-8 border-y-2 border-ink bg-paper/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-2xl md:border-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">Filter:</span>
          {CATS.map((c) => (
            <button
              key={c.key}
              type="button"
              className="chip"
              aria-pressed={active.has(c.key)}
              style={{ ["--ch" as string]: c.color, ["--chc" as string]: "var(--color-ink)" }}
              onClick={() => toggle(c.key)}
            >
              <span aria-hidden>{c.emoji}</span> {c.label}
              <span className="text-xs opacity-70">{events.filter((e) => e.category === c.key).length}</span>
            </button>
          ))}
          <label className="relative ml-auto w-full sm:w-64">
            <span className="sr-only">Search history</span>
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input className="field pl-9" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </div>

      {groups.length === 0 && <p className="notice">No events match these filters.</p>}

      <div className="relative">
        <div className="absolute bottom-0 left-[18px] top-0 w-0 border-l-[3px] border-dashed border-ink/30 md:left-[148px]" aria-hidden />
        {groups.map((g) => (
          <section key={g.key} className="mb-10" aria-labelledby={`g-${g.key}`}>
            <h2 id={`g-${g.key}`} className="display relative z-10 mb-4 inline-block -rotate-1 rounded-lg border-[2.5px] border-ink bg-sun px-3 py-1 text-lg font-extrabold uppercase shadow-[3px_3px_0_var(--color-ink)] md:ml-[100px]">
              {g.label}
            </h2>
            <ol className="space-y-4">
              {g.items.map((e, i) => {
                const cat = CATS.find((c) => c.key === e.category)!;
                const body = (
                  <motion.div
                    initial={{ opacity: 0, x: 16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ delay: Math.min(i * 0.03, 0.3) }}
                    className={cn(
                      "sketch-soft relative bg-[#fffdf7] p-4",
                      e.tone === "milestone" && "bg-sun-soft",
                      e.tone === "warning" && "bg-coral-soft/50",
                      e.href && "lift",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="sticker text-[11px]" style={{ ["--st" as string]: cat.color }}>{cat.emoji} {cat.label}</span>
                      {e.tone === "milestone" && <span className="sticker text-[11px]" style={{ ["--st" as string]: "var(--color-sun)" }}>★ milestone</span>}
                      <span className="text-xs font-semibold text-ink-soft md:hidden">{e.dateLabel}</span>
                    </div>
                    <h3 className="mt-2 font-extrabold leading-snug">{e.title}</h3>
                    {e.body && <p className="mt-1 text-sm text-ink-soft">{e.body}</p>}
                    <p className="mt-2 text-[11px] font-semibold text-ink-mute">Source: {e.source}</p>
                  </motion.div>
                );
                return (
                  <li key={e.id} className="relative grid grid-cols-[36px_1fr] gap-3 md:grid-cols-[130px_36px_1fr]">
                    <p className="tabular hidden pt-4 text-right text-sm font-bold md:block">{e.dateLabel}</p>
                    <span className="relative z-10 mt-4 grid h-9 w-9 place-items-center rounded-full border-[2.5px] border-ink text-base shadow-[2px_2px_0_var(--color-ink)]" style={{ background: cat.color }} aria-hidden>
                      {e.tone === "milestone" ? "★" : cat.emoji}
                    </span>
                    {e.href ? <Link href={e.href} className="block">{body}</Link> : body}
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      <NoteForm open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function NoteForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { upsert, toast } = useHealth();
  const [v, setV] = useState({ date: todayISO(), category: "general" as HistoryCategory, title: "", body: "", kind: "note" as "note" | "milestone" });
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Add a health note" color="var(--color-mint-soft)">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (v.title.trim().length < 2) return setErr("Give the note a short title.");
          if (v.date > todayISO()) return setErr("Date can’t be in the future.");
          const note: HealthNote = { id: uid("note"), date: v.date || null, category: v.category, title: v.title.trim(), body: v.body.trim(), kind: v.kind, source: { kind: "manual", label: "Manual entry" }, createdAt: new Date().toISOString() };
          await upsert("notes", [note]);
          toast("Note added to your history");
          setV({ ...v, title: "", body: "" });
          setErr(null);
          onClose();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="n-date">Date</label>
            <input id="n-date" type="date" className="field" max={todayISO()} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="n-cat">Category</label>
            <select id="n-cat" className="field" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as HistoryCategory })}>
              {CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="n-kind">Type</label>
            <select id="n-kind" className="field" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as "note" | "milestone" })}>
              <option value="note">Note</option>
              <option value="milestone">Milestone</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="n-title">Title</label>
          <input id="n-title" className="field" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder="e.g. Blood test with Dr. …" />
        </div>
        <div>
          <label className="label" htmlFor="n-body">Details</label>
          <textarea id="n-body" className="field min-h-[110px]" value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} />
        </div>
        {err && <p className="notice" role="alert">{err}</p>}
        <button className="btn btn-primary">Save note</button>
      </form>
    </Modal>
  );
}
