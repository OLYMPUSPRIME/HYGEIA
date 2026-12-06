# HYGEIA — Elevate Now

*A healthier you. A brighter tomorrow.*

A doodle-styled personal health journal. It covers diet plans, weight and body measurements (with an illustrative 3D body), medications, fitness, a dated health history, and a central import centre.

Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4, Framer Motion, React Three Fiber, Recharts, Lucide and Supabase.

> **Not medical advice.** HYGEIA displays what your records say. It never invents medications, doses, schedules, measurements or workouts. When something is missing it says so, for example *"Information unavailable — verify original prescription."*

---

## Contents

1. [Quick start](#quick-start)
2. [How data flows](#how-data-flows)
3. [Site login](#site-login)
4. [Local mode vs Supabase mode](#local-mode-vs-supabase-mode)
5. [Setting up Supabase](#setting-up-supabase)
6. [Deploying to Vercel](#deploying-to-vercel)
7. [Environment variables](#environment-variables)
8. [The history files in `data/`](#the-history-files-in-data)
9. [Import formats](#import-formats)
10. [Project structure](#project-structure)
11. [Scripts and tests](#scripts-and-tests)

---

## Quick start

Requires **Node.js 20.9 or newer**.

```bash
npm install
npm run dev          # http://localhost:3000
```

With no environment variables set, the app runs in **local mode**: everything you add is stored in your browser's IndexedDB. The header shows a **"Local mode · this browser"** badge so this is never confused with a synced deployment.

Production build:

```bash
npm run build
npm start
```

## How data flows

```
data/*.md ──(read-only, parsed on the server)──► seed records ─┐
                                                               ├─► merged view ─► pages
IndexedDB (local)  or  Supabase (signed in) ──► your records ──┘
```

- **Seed data** comes from the four Markdown files in `data/`. These files are **never modified**. Seed records are marked read-only in the UI and labelled with their source file.
- **Your records** are everything added through the app: forms, imports, meal logs and preferences. They live in IndexedDB (local mode) or in Supabase (production mode).
- Nothing overwrites existing data without an explicit choice. On a date clash, both the forms and the import centre ask whether to **skip**, **keep both** or **replace**. Seed records can never be replaced.
- Diet plans are versioned. Uploading a plan with the same name creates a new version, and the old one stays intact.

## Site login

Set a password and the **whole site** needs a login: every page, including the history from `data/*.md`.

```bash
# .env.local (git-ignored) — or Vercel → Settings → Environment Variables
HYGEIA_LOGIN_USER=hygeia
HYGEIA_LOGIN_PASSWORD=pick-a-long-passphrase
HYGEIA_AUTH_SECRET=<long random string>
# node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

How it works:
- **The gate:** `src/proxy.ts` runs before every request, prerendered pages included. Visitors without a valid session are sent to `/login`, and after signing in they return to the page they asked for.
- **The session:** a signed, `httpOnly` cookie that lasts 30 days. **Log out** is in the top bar.
- **Signing everyone out:** change `HYGEIA_LOGIN_PASSWORD` or `HYGEIA_AUTH_SECRET`.
- **Turning it off:** leave `HYGEIA_LOGIN_PASSWORD` empty and the site stays open. The `/login` page then says login is switched off.
- **The login page itself** carries no health data, because the journal's data is loaded only by `app/(journal)/layout.tsx`.
- **Wrong passwords** are slowed down. There is no lockout counter, because serverless instances don't share memory. Use a long passphrase.

This is a single-user lock for a personal site. If you also use Supabase mode, the Supabase sign-in still protects your synced records; **Log out** ends both sessions.

## Local mode vs Supabase mode

| | Local / demo mode | Supabase / production mode |
|---|---|---|
| Enabled when | `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` is empty | Both are set |
| Where your entries live | This browser (IndexedDB) | Postgres tables protected by Row Level Security |
| Uploaded documents | IndexedDB | Private Storage bucket `health-documents` |
| Sign-in | None | Required (email + password, or magic link) |
| Header badge | 🟡 Local mode · this browser | 🟢 Synced · Supabase |

In local mode, use **Add data → Download JSON backup** now and then. Clearing site data deletes local entries.

## Setting up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the migration in `supabase/migrations/20261206000000_hygeia_schema.sql`, using either:
   - **SQL editor**: paste the file and run it; or
   - **CLI**: `supabase link --project-ref <ref>` then `supabase db push`.

   The migration creates:
   - **Tables:** `weight_history`, `body_measurements`, `diet_plans`, `meals`, `daily_meal_logs`, `prescriptions`, `medications`, `medication_schedules`, `fitness_records`, `health_milestones`, `import_history`, `user_preferences`.
   - **Access rules:** a Row Level Security policy on every table, so each user can only read or write rows where `user_id = auth.uid()`.
   - **Storage:** the private `health-documents` bucket, with per-user folder policies.
3. Create your user. Go to **Authentication → Users → Add user** and enter an email and password. Alternatively, enable email magic links and sign in from the app.
   - HYGEIA is a single-person journal. Consider turning off **"Allow new users to sign up"** under Authentication → Providers → Email.
4. Copy **Project URL** and the **anon / publishable key** from Project Settings → API into `.env.local`:

   ```bash
   cp .env.example .env.local
   # then fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
   ```

5. Restart `npm run dev`. The app now asks you to sign in.

The anon key is meant to be public. Security comes from RLS. **Never** put the `service_role` key in any `NEXT_PUBLIC_*` variable or in the repo.

## Deploying to Vercel

1. Push the repo to GitHub. `.env*` files are git-ignored; only `.env.example` is committed.
2. In Vercel, choose **Add New → Project**, import the repo, and keep the framework preset **Next.js**. No build settings need changing.
3. Under **Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_SUPABASE_BUCKET` (optional; defaults to `health-documents`)
   - `HYGEIA_LOGIN_USER`, `HYGEIA_LOGIN_PASSWORD`, `HYGEIA_AUTH_SECRET`: the [site login](#site-login)
   - `HYGEIA_SEED`: see the warning below
4. Deploy. `next.config.ts` already ships the `data/` folder with the build (`outputFileTracingIncludes`).
5. In Supabase → Authentication → URL Configuration, add your Vercel domain to **Site URL / Redirect URLs** so magic links return to the app.

> ⚠️ **Privacy: the history files are embedded in the rendered pages.** Records from `data/*.md` are parsed at build time and included in the page HTML. Without protection, anyone who can open the deployment can read them. For any deployment others can reach, do one of the following:
> - set the [site login](#site-login) variables, so no page is served before you sign in; or
> - set `HYGEIA_SEED=off`, then import `Body.md`, `weight.md` and `food.md` through **Add data** while signed in to Supabase, so they are stored in your RLS-protected account.
>
> Either way, keep the GitHub repository **private**, because `data/` is in it.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | Supabase project URL. Leave empty for local mode. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | Supabase anon/publishable key. Leave empty for local mode. |
| `NEXT_PUBLIC_SUPABASE_BUCKET` | client | Storage bucket for documents (default `health-documents`). |
| `HYGEIA_LOGIN_USER` | server | Site login username (default `hygeia`). |
| `HYGEIA_LOGIN_PASSWORD` | server | Site login password. Empty = no login. |
| `HYGEIA_AUTH_SECRET` | server | Signs the session cookie. Use a long random string. |
| `HYGEIA_SEED` | server, build time | `on` (default) embeds `data/*.md`; `off` leaves the history files out of the build. |

## The history files in `data/`

| File | What HYGEIA reads from it |
|---|---|
| `weight.md` | The weigh-in log (the JSON `weight_history` block first, then tables) and the target weight. Dated milestone bullets go to the health history. |
| `Body.md` | Measurement sessions (the JSON `measurement_history` block first, then session sections or wide tables), each with its status and per-site methods. |
| `food.md` | Every dated plan heading becomes a plan version. Meal slots, options, nutrition, the swap list, the portion guide, the weekly rotation and preferences are extracted. Entries without a meal chart are kept as **archived / notes only**. |
| `medi.md` | Read from its section headings and tables; both pipe tables and Pandoc-style tables (dashed column rules, wrapped cells) work. One record per medicine, with a history line for every mention. The **latest reported plan** is the only thing that makes a medicine active. User-reported changes are labelled *User-reported*. Written prescriptions, the pharmacy order, consultation notes, the questions for the prescriber, the safety notes and the weekly checklist each get their own place. |

Behaviour worth knowing:

- **Weight and circumference histories are kept separate**, as the files require.
- Sessions marked invalid (Body.md, 2 Sept 2026) are shown but excluded from progress.
- Measurements are only compared when the method matches. For example, the Dec 2026 shoulder value is *front only*, while Aug was *full circumference*, so shoulder change is shown as "not comparable".
- Milestones are **computed from the log**, so the log and the narrative can disagree. The log reaches 10 kg down on **9 Oct 2026** (122.8 kg); the narrative bullet in `weight.md` says 16 Nov. Both appear in the history, each with its source.
- A diet plan is only **current** when today falls inside its date range, or when you mark it as current. Otherwise it is historical.
- An old prescription is never treated as active automatically. Any "active" medication past its end date is flagged for review.
- Medication schedules only use timings the file states. Weekly medicines (for example "Sunday morning") appear only on their day, and SOS medicines are never put in a time slot.
- When a stated course length (for example "30 days" from a 24-Oct prescription) would already have run out, the medicine stays on the schedule, because the latest plan still lists it, but it carries a "confirm whether to continue" warning.

To update the history, edit the Markdown files and redeploy. Alternatively, import new files through **Add data**; the files themselves are never written to.

## Import formats

Open **Add data** (`/import`). The workflow is: upload → detect type → extract → display → validate → check duplicates → **confirm** → save → refresh. Every import is logged with its file name, date, category, records added, replaced and skipped, and status.

**Body: CSV / JSON / MD.** Provide a date column plus any of the fields below. Header synonyms are understood, such as `Waist (cm)`, `waist_cm` and `waistCm`.

```csv
date,weight_kg,waist_cm,hip_cm,thigh_cm
2026-12-06,121.2,114,,
```

Recognised fields: `weight`, `head`, `shoulder`, `chest`, `waist`, `abdomen`, `high_hip`, `hip`, `thigh`, `waist_to_knee`, `knee`, `ankle`, `status`, `notes`, and a `methods` object in JSON.

Rows labelled *example / sample / demo* are skipped. Implausible values (for example a weight outside 25–350 kg) are dropped and listed, never "corrected".

JSON may be an array or `{ "weight_history": [...] }`, `{ "measurement_history": [...] }`, `{ "entries": [...] }`, and so on.

**Diet plan: MD / JSON.** Markdown uses `### <date> — <plan name>` headings, `Breakfast options` style sections, and option lines like `1. Moong dal chilla — 320 kcal; 18 g protein; 40 g carbs; 9 g fat`. JSON looks like this:

```json
{ "name": "My plan", "startDate": "2027-01-05", "targets": { "calories": 1600, "protein": 85 },
  "mealSlots": [{ "key": "breakfast", "label": "Breakfast", "options": [{ "name": "Poha", "calories": 300, "protein": 9 }] }] }
```

**Prescription: PDF / PNG / JPG.**
- **Text extraction** runs on your device: pdf.js for text PDFs, Tesseract OCR for images and scans.
- **Your review:** every candidate field is editable, and you must choose a status (active / completed / discontinued / historical) before saving.
- **Time slots:** these are only filled when the prescription states timing explicitly, such as `1-0-1`, "after dinner" or "bedtime".
- **The original file** is stored as uploaded.
- **Network use:** the OCR language data (Tesseract) and the pdf.js worker are fetched from public CDNs the first time they are used. The document itself never leaves the browser.

**Fitness: CSV / JSON.**

```csv
date,type,duration_min,intensity,distance_km,calories,notes
2026-12-06,Brisk walk,40,moderate,3.2,,evening loop
```

## Project structure

```
src/
├── proxy.ts             site login gate (runs before every request)
├── app/
│   ├── (journal)/       routes: / · /diet · /diet/[planId] · /body · /medications · /fitness · /history · /import
│   ├── login/           sign-in page (no health data)
│   └── api/auth/        login / logout handlers
├── components/
│   ├── charts/          Recharts weight + monthly change charts
│   ├── doodles/         hand-drawn SVG decorations & illustrations
│   ├── layout/          nav (top + mobile bottom), shell, footer, sign-in
│   ├── three/           BodyScene (R3F illustrative body + projected label overlay)
│   └── ui/              primitives (cards, stats, modal, segmented control…)
├── features/            page-level views: home, diet, body, medications, fitness, history, import
├── lib/
│   ├── parsers/         Markdown, body, food, medi, fitness, prescription-text parsers (pure)
│   ├── seed/            buildSeed (pure) + loadSeed (server-only, reads data/)
│   ├── import/          detection → extraction → duplicate classification (pure)
│   ├── auth/            site-login session signing & checks
│   ├── database/        Repository interface, IndexedDB + Supabase implementations
│   ├── store/           HealthProvider (React context)
│   ├── ocr/             pdf.js / Tesseract text extraction
│   ├── validation/      zod schemas for forms
│   └── derive.ts        stats, comparisons, plan status, badges, history events
├── styles/globals.css   design tokens & sketch components
└── types/health.ts      domain types
supabase/migrations/     schema, RLS, storage bucket
tests/                   node:test suites for parsers, derive and import pipeline
```

## Scripts and tests

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build (Turbopack) |
| `npm start` | Serve the production build |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Parser, derive and import-pipeline tests (`node --test`, using Node's built-in TypeScript stripping) |

The tests run against the real `data/` files and also assert that parsing leaves them byte-for-byte unchanged.

**Accessibility and motion.**
- **Reduced motion:** all animation respects `prefers-reduced-motion`.
- **Charts:** each has a table view.
- **3D body:** labels are real buttons, and every site is also selectable from a dropdown.
- **Printing:** the print stylesheet removes navigation and decoration.
