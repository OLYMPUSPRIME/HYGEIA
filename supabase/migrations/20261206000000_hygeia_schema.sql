-- ════════════════════════════════════════════════════════════════════
-- HYGEIA — Elevate Now · initial schema
-- Every table is owned per-user and protected by Row Level Security:
-- a signed-in user can only ever read / write their own rows.
--
-- Dates that may be month-precision ("2026-08") are stored as text in
-- ISO form (YYYY-MM-DD or YYYY-MM) so nothing is invented to fit a DATE.
-- Historical records parsed from /data/*.md are NOT stored here; they are
-- read from the repository at build/runtime and merged in the app.
-- ════════════════════════════════════════════════════════════════════

-- ─── Weight history ────────────────────────────────────────────────
create table if not exists public.weight_history (
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id                   text not null,
  date                 text not null check (date ~ '^\d{4}-\d{2}(-\d{2})?$'),
  date_precision       text not null default 'day' check (date_precision in ('day', 'month', 'unknown')),
  weight_kg            numeric(6, 2) not null check (weight_kg between 20 and 400),
  notes                text,
  verification         text not null default 'user_entered',
  include_in_progress  boolean not null default true,
  source               jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists weight_history_date_idx on public.weight_history (user_id, date);

-- ─── Body measurements (one row per measuring session, all in cm) ──
create table if not exists public.body_measurements (
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id                   text not null,
  date                 text not null check (date ~ '^\d{4}-\d{2}(-\d{2})?$'),
  date_precision       text not null default 'day',
  unit                 text not null default 'cm' check (unit = 'cm'),
  head_cm              numeric(5, 1),
  shoulder_cm          numeric(5, 1),
  chest_cm             numeric(5, 1),
  waist_cm             numeric(5, 1),
  abdomen_cm           numeric(5, 1),
  high_hip_cm          numeric(5, 1),
  hip_cm               numeric(5, 1),
  thigh_cm             numeric(5, 1),
  waist_to_knee_cm     numeric(5, 1),
  knee_cm              numeric(5, 1),
  ankle_cm             numeric(5, 1),
  -- e.g. {"shoulderCm": "front_only"} — sessions with different methods are never compared
  methods              jsonb not null default '{}'::jsonb,
  status               text not null default 'reliable' check (status in ('reliable', 'invalidated', 'unverified')),
  include_in_progress  boolean not null default true,
  notes                text,
  source               jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists body_measurements_date_idx on public.body_measurements (user_id, date);

-- ─── Diet plans (versioned — never overwritten) ─────────────────────
create table if not exists public.diet_plans (
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id               text not null,
  name             text not null,
  date_label       text not null default '',
  start_date       text,
  end_date         text,
  source_document  text,
  coach            text,
  prepared_for     text,
  reviewed_on      text,
  notes            jsonb not null default '[]'::jsonb,
  targets          jsonb not null default '{}'::jsonb,   -- calories, protein, carbs, fat, fibre, waterL
  slots            jsonb not null default '[]'::jsonb,   -- slot metadata (key, label, timeWindow, calorieTarget)
  swap_list        jsonb not null default '[]'::jsonb,
  portion_guide    jsonb not null default '[]'::jsonb,
  complete         boolean not null default false,
  archived         boolean not null default false,
  source           jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  primary key (user_id, id)
);

-- ─── Meals (options inside a plan's meal slot) ──────────────────────
create table if not exists public.meals (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id            text not null,
  plan_id       text not null,
  slot          text not null check (slot in ('early_breakfast','breakfast','mid_morning','lunch','evening_snack','dinner','bedtime')),
  option_index  integer not null,
  name          text not null,
  components    jsonb not null default '[]'::jsonb,   -- [{item, quantity, note}]
  calories      numeric(7, 1),
  protein       numeric(6, 1),
  carbs         numeric(6, 1),
  fat           numeric(6, 1),
  fibre         numeric(6, 1),
  source_text   text,
  primary key (user_id, id),
  foreign key (user_id, plan_id) references public.diet_plans (user_id, id) on delete cascade
);
create index if not exists meals_plan_idx on public.meals (user_id, plan_id);

-- ─── Daily meal logs (selections + consumed flags per day) ──────────
create table if not exists public.daily_meal_logs (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,                 -- `${date}__${planId}`
  date        text not null,
  plan_id     text not null,
  selections  jsonb not null default '{}'::jsonb,
  consumed    jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists daily_meal_logs_date_idx on public.daily_meal_logs (user_id, date);

-- ─── Prescriptions (one per document) ───────────────────────────────
create table if not exists public.prescriptions (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id              text not null,
  date            text,
  date_label      text not null default '',
  title           text not null,
  details         text,
  clinician       text,
  facility        text,
  document_path   text,                      -- object path in the storage bucket
  document_name   text,
  document_type   text,
  extracted_text  text,                      -- OCR / PDF text, kept for audit
  verification    text not null default 'unknown',
  referenced_on   text,
  source          jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  primary key (user_id, id)
);

-- ─── Medications ────────────────────────────────────────────────────
create table if not exists public.medications (
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id                   text not null,
  prescription_id      text,
  name                 text not null,
  strength             text,
  dosage               text,
  frequency            text,
  route                text,
  prescribed_date      text,
  start_date           text,
  end_date             text,
  food_instructions    text,
  indication           text,
  clinician            text,
  prescription_source  text,
  status               text not null default 'active' check (status in ('active', 'completed', 'discontinued', 'historical')),
  notes                text,
  verification         text not null default 'user_entered',
  source               jsonb not null default '{}'::jsonb,
  created_at           timestamptz not null default now(),
  primary key (user_id, id)
);

-- ─── Medication schedules (only explicit, prescription-backed timings) ─
create table if not exists public.medication_schedules (
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  medication_id  text not null,
  slot           text not null check (slot in ('early_morning', 'morning', 'afternoon', 'evening', 'bedtime')),
  time           text,                        -- "08:00" when the prescription states a time
  primary key (user_id, medication_id, slot),
  foreign key (user_id, medication_id) references public.medications (user_id, id) on delete cascade
);

-- ─── Fitness records ────────────────────────────────────────────────
create table if not exists public.fitness_records (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id            text not null,
  date          text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  type          text not null,
  duration_min  numeric(6, 1),
  intensity     text check (intensity in ('light', 'moderate', 'hard')),
  distance_km   numeric(7, 2),
  calories      numeric(7, 1),
  notes         text,
  source        jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists fitness_records_date_idx on public.fitness_records (user_id, date);

-- ─── Health milestones & notes ──────────────────────────────────────
create table if not exists public.health_milestones (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id          text not null,
  date        text,
  date_label  text,
  category    text not null check (category in ('diet', 'body', 'medication', 'fitness', 'general')),
  title       text not null,
  body        text not null default '',
  kind        text not null default 'note' check (kind in ('note', 'milestone')),
  source      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- ─── Import history ─────────────────────────────────────────────────
create table if not exists public.import_history (
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id                  text not null,
  filename            text not null,
  imported_at         timestamptz not null default now(),
  category            text not null check (category in ('body', 'diet', 'prescription', 'fitness')),
  added               integer not null default 0,
  duplicates_skipped  integer not null default 0,
  replaced            integer not null default 0,
  status              text not null check (status in ('completed', 'partial', 'cancelled', 'failed')),
  message             text,
  primary key (user_id, id)
);

-- ─── Preferences ────────────────────────────────────────────────────
create table if not exists public.user_preferences (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  current_plan_id  text,
  goal_weight_kg   numeric(6, 2),
  updated_at       timestamptz not null default now()
);

-- ════════════════════════════════════════════════════════════════════
-- Row Level Security
-- ════════════════════════════════════════════════════════════════════
do $$
declare t text;
begin
  foreach t in array array[
    'weight_history', 'body_measurements', 'diet_plans', 'meals', 'daily_meal_logs',
    'prescriptions', 'medications', 'medication_schedules', 'fitness_records',
    'health_milestones', 'import_history', 'user_preferences'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ════════════════════════════════════════════════════════════════════
-- Storage: private bucket for original prescription documents & uploads
-- Objects live under "<user_id>/…" and only that user can touch them.
-- ════════════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('health-documents', 'health-documents', false, 20971520,
        array['application/pdf', 'image/png', 'image/jpeg', 'text/markdown', 'text/csv', 'application/json', 'text/plain'])
on conflict (id) do nothing;

drop policy if exists "hygeia own documents read" on storage.objects;
create policy "hygeia own documents read" on storage.objects for select to authenticated
  using (bucket_id = 'health-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "hygeia own documents insert" on storage.objects;
create policy "hygeia own documents insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'health-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "hygeia own documents delete" on storage.objects;
create policy "hygeia own documents delete" on storage.objects for delete to authenticated
  using (bucket_id = 'health-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
