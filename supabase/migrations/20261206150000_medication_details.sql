-- HYGEIA — medication detail fields (weekly days, as-needed, dose log, record
-- history, prescription diagnoses / instructions / line items).
-- Additive only: safe to run on a database created by 20261206000000_hygeia_schema.sql.

alter table public.medication_schedules
  add column if not exists days text[];                 -- e.g. {sun}; null = every day

alter table public.medications
  add column if not exists timing_text   text,          -- timing exactly as written
  add column if not exists as_needed     boolean not null default false,
  add column if not exists status_unclear boolean not null default false,
  add column if not exists course_days   integer,
  add column if not exists flags         jsonb not null default '[]'::jsonb,  -- questions for the prescriber
  add column if not exists dose_log      jsonb not null default '[]'::jsonb,  -- [{date, dose, timing, note}]
  add column if not exists history       jsonb not null default '[]'::jsonb;  -- [{date, dateLabel, text}]

alter table public.prescriptions
  add column if not exists kind            text not null default 'prescription'
    check (kind in ('prescription', 'pharmacy_order')),
  add column if not exists patient_details text,
  add column if not exists diagnoses       jsonb not null default '[]'::jsonb,
  add column if not exists instructions    jsonb not null default '[]'::jsonb,
  add column if not exists items           jsonb not null default '[]'::jsonb;
