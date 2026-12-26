-- How many voice passes an inspection has used, so one link cannot run up the bill.
alter table public.capture_inspections add column if not exists voice_passes integer not null default 0;
