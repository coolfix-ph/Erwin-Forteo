-- CoolFix 021: service report ng technician sa bawat trabaho.
-- Findings, ginawa, piyesang ginamit, rekomendasyon at before/after na litrato.
-- Makikita ng technician, ng customer ng booking, ng admin, at ng company (kung kumpirmadong under nito ang technician).
-- Patakbuhin PAGKATAPOS ng 020_more_services.sql. Ligtas patakbuhin ulit.

create table if not exists public.service_reports (
  booking_id bigint primary key references public.bookings(id) on delete cascade,
  tech_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  findings text not null check (char_length(findings) between 5 and 2000),
  work_done text not null check (char_length(work_done) between 5 and 2000),
  parts text not null default '' check (char_length(parts) <= 1000),
  recommend text not null default '' check (char_length(recommend) <= 1000),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_reports_tech on public.service_reports (tech_id, updated_at desc);
alter table public.service_reports enable row level security;

-- Sino ang pwedeng makakita ng report ng isang booking
create or replace function public.sr_can_see(bid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b
    where b.id = bid and (
      auth.uid() in (b.customer_id, b.tech_id) or public.is_admin()
      or exists (select 1 from public.profiles p where p.id = b.tech_id and p.company_id = auth.uid()
                 and p.company_ok and p.company_since is not null and coalesce(b.done_at, b.updated_at) >= p.company_since)))
$$;

-- Technician lang ng booking ang gagawa/mag-e-edit: kapag "Dumating na" o hanggang 7 araw pagka-Natapos.
create or replace function public.sr_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare b public.bookings; e jsonb;
begin
  select * into b from public.bookings where id = new.booking_id;
  if b.id is null then raise exception 'Walang ganitong booking'; end if;
  if b.tech_id is distinct from auth.uid() then raise exception 'Ang technician lang ng booking ang pwedeng gumawa ng service report'; end if;
  if b.status not in ('Dumating na', 'Natapos') then raise exception 'Pwede lang gumawa ng service report kapag nasa customer ka na o tapos na ang trabaho'; end if;
  if b.status = 'Natapos' and coalesce(b.done_at, b.updated_at) < now() - interval '7 days' then raise exception 'Lampas na sa 7 araw mula natapos ang trabaho. Hindi na mababago ang report'; end if;
  for e in select * from jsonb_array_elements(new.photos) loop
    if jsonb_typeof(e) <> 'object' or (e->>'k') not in ('before', 'after')
       or coalesce(e->>'p', '') not like b.tech_id::text || '/' || b.id::text || '/%' then
      raise exception 'Mali ang litrato sa report'; end if;
  end loop;
  new.tech_id := b.tech_id;
  if tg_op = 'UPDATE' then new.booking_id := old.booking_id; new.created_at := old.created_at; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists service_reports_guard on public.service_reports;
create trigger service_reports_guard before insert or update on public.service_reports for each row execute function public.sr_guard();

drop policy if exists "service_reports read" on public.service_reports;
create policy "service_reports read" on public.service_reports for select to authenticated using (public.sr_can_see(booking_id));
drop policy if exists "service_reports tech insert" on public.service_reports;
create policy "service_reports tech insert" on public.service_reports for insert to authenticated with check (tech_id = auth.uid());
drop policy if exists "service_reports tech update" on public.service_reports;
create policy "service_reports tech update" on public.service_reports for update to authenticated using (tech_id = auth.uid()) with check (tech_id = auth.uid());

grant select, insert, update on public.service_reports to authenticated;
revoke all on public.service_reports from anon;
revoke truncate, references, trigger, delete on public.service_reports from authenticated;
revoke execute on function public.sr_guard() from public, anon, authenticated;
revoke execute on function public.sr_can_see(bigint) from public, anon;
grant execute on function public.sr_can_see(bigint) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.service_reports;
exception when duplicate_object then null; end $$;

-- Litrato ng report (private): <tech id>/<booking id>/<file>.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('service-photos', 'service-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.sr_photo_ok(name text, upload boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare f text[] := storage.foldername(name); bid bigint;
begin
  if array_length(f, 1) is distinct from 2 or f[2] !~ '^[0-9]{1,18}$' then return false; end if;
  bid := f[2]::bigint;
  if upload then
    return f[1] = auth.uid()::text and exists (select 1 from public.bookings b where b.id = bid and b.tech_id = auth.uid());
  end if;
  return exists (select 1 from public.bookings b where b.id = bid and b.tech_id::text = f[1]) and public.sr_can_see(bid);
end $$;
revoke execute on function public.sr_photo_ok(text, boolean) from public, anon;
grant execute on function public.sr_photo_ok(text, boolean) to authenticated;

drop policy if exists "service photos upload" on storage.objects;
create policy "service photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'service-photos' and public.sr_photo_ok(name, true));
drop policy if exists "service photos read" on storage.objects;
create policy "service photos read" on storage.objects for select to authenticated
  using (bucket_id = 'service-photos' and public.sr_photo_ok(name, false));
drop policy if exists "service photos delete" on storage.objects;
create policy "service photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'service-photos' and public.sr_photo_ok(name, true));
