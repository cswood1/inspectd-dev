-- The inspector capture app: inspections, the answers and files each phone sends, and private storage.
-- Additions only. Nothing here reads or changes checkout, orders, reports or the platform schema.
-- Every table is closed to the public keys (row security on, no policies, no grants). Only the capture
-- edge function reaches them, using the inspection's private link or the staff code.

create table public.capture_inspections (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^(INS-[0-9]{4}-[EC][0-9A-Z]{3}|OS-[0-9]{4}-[0-9A-Z]{4})$'),
  token text not null unique check (length(token) between 20 and 64),
  details jsonb not null default '{}'::jsonb,
  is_test boolean not null default false,
  status text not null default 'open' check (status in ('open', 'submitted', 'closed')),
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  last_seen_at timestamptz,
  submitted_at timestamptz,
  submitted_device text
);
comment on table public.capture_inspections is 'One row per inspection in the capture app. ref is the same inspection ID the platform uses. token is the private link at /i/<token>.';

create table public.capture_answers (
  inspection_id uuid not null references public.capture_inspections(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 64),
  state jsonb not null,
  saved_at timestamptz not null default now(),
  user_agent text,
  primary key (inspection_id, device_id)
);
comment on table public.capture_answers is 'Everything the inspector tapped, typed or said, per phone, so a second phone never overwrites the first.';

create table public.capture_files (
  inspection_id uuid not null references public.capture_inspections(id) on delete cascade,
  device_id text not null check (length(device_id) between 8 and 64),
  file_key text not null check (file_key ~ '^(photo|note):[A-Za-z0-9_-]{1,80}$'),
  path text not null,
  rev bigint not null,
  bytes bigint not null default 0,
  mime text,
  meta jsonb not null default '{}'::jsonb,
  uploaded_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (inspection_id, device_id, file_key)
);
comment on table public.capture_files is 'Photos and voice recordings that arrived, in the private capture-media bucket. removed_at marks one the inspector deleted.';

create table public.capture_code_misses (
  id bigint generated always as identity primary key,
  who text not null,
  at timestamptz not null default now()
);
create index capture_code_misses_who_at on public.capture_code_misses (who, at desc);
comment on table public.capture_code_misses is 'Wrong staff codes, by hashed address, to slow down guessing.';

alter table public.capture_inspections enable row level security;
alter table public.capture_answers enable row level security;
alter table public.capture_files enable row level security;
alter table public.capture_code_misses enable row level security;

revoke all on public.capture_inspections, public.capture_answers, public.capture_files, public.capture_code_misses from anon, authenticated, public;
grant select, insert, update, delete on public.capture_inspections, public.capture_answers, public.capture_files, public.capture_code_misses to service_role;

-- Private: files are only reached through short-lived signed addresses.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('capture-media', 'capture-media', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg', 'audio/aac', 'audio/wav'])
on conflict (id) do nothing;
