-- Open inspections: started by an inspector at /new, with no order behind them.
-- Additions only. platform.requests is read to keep inspection IDs unique, never written.

alter table public.capture_inspections
  add column if not exists source text not null default 'link' check (source in ('link', 'open')),
  add column if not exists inspector jsonb;
comment on column public.capture_inspections.source is 'link: made by the portal for an inspection it holds. open: started by an inspector at /new.';
comment on column public.capture_inspections.inspector is 'Open inspections only: the name, phone and email the inspector gave.';

-- Makes an open inspection, or updates its details while it is still open. Safe to repeat with the same token.
-- The ID is in the Partner OS series. A daily limit keeps a leaked address from filling the database.
create or replace function public.capture_start(p_token text, p_details jsonb, p_inspector jsonb, p_test boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.capture_inspections;
  letters constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_ref text;
begin
  for i in 1..32 loop
    select * into r from public.capture_inspections where token = p_token;
    if found then
      if r.source <> 'open' then return null; end if;
      if r.status = 'open' then
        update public.capture_inspections set details = p_details, inspector = p_inspector where id = r.id;
      end if;
      return jsonb_build_object('ref', r.ref, 'test', r.is_test);
    end if;
    if (select count(*) from public.capture_inspections where source = 'open' and created_at > now() - interval '1 day') >= 300 then
      return jsonb_build_object('full', true);
    end if;
    select 'OS-' || to_char(now() at time zone 'utc', 'YYMM') || '-' || string_agg(substr(letters, 1 + floor(random() * length(letters))::int, 1), '')
      into v_ref from generate_series(1, 4);
    if not exists (select 1 from platform.requests where ref = v_ref) then
      insert into public.capture_inspections (ref, token, details, inspector, is_test, source)
      values (v_ref, p_token, p_details, p_inspector, p_test, 'open')
      on conflict do nothing;
    end if;
  end loop;
  raise exception 'no free inspection ID';
end;
$$;
revoke all on function public.capture_start(text, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.capture_start(text, jsonb, jsonb, boolean) to service_role;

-- VIN photos read, only to limit how many can be. No photo or VIN is kept here.
create table if not exists public.capture_vin_reads (
  id bigint generated always as identity primary key,
  device_id text not null,
  at timestamptz not null default now()
);
create index if not exists capture_vin_reads_at on public.capture_vin_reads (at);
alter table public.capture_vin_reads enable row level security;
revoke all on public.capture_vin_reads from anon, authenticated, public;

create or replace function public.capture_vin_read(p_device text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.capture_vin_reads where at > now() - interval '1 day') >= 1000
     or (select count(*) from public.capture_vin_reads where at > now() - interval '1 day' and device_id = p_device) >= 60 then
    return false;
  end if;
  insert into public.capture_vin_reads (device_id) values (p_device);
  return true;
end;
$$;
revoke all on function public.capture_vin_read(text) from public, anon, authenticated;
grant execute on function public.capture_vin_read(text) to service_role;
