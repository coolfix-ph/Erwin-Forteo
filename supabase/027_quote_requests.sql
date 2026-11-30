-- 027: Ipa-quote muna bago mag-book.
-- Patakbuhin sa Supabase SQL Editor pagkatapos ng 025 at 026. Ligtas itong patakbuhin ulit.
--
-- 1) Customer: pumili ng serbisyo at technician, tapos "Ipa-quote muna" (quote_ask).
-- 2) Technician: pwedeng i-edit ang request (serbisyo) at ilagay ang napagkasunduang presyo (quote_reply).
-- 3) Customer: kapag payag, i-book gamit ang quote. Ang napagkasunduang presyo ang opisyal na presyo ng booking.
--    Kung tatanggihan, quote_answer(qid, false). Hindi apektado ang regular na booking.

create table if not exists public.quote_requests (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  tech_id uuid not null references public.profiles(id) on delete cascade,
  cust_name text not null default '',
  tech_name text not null default '',
  items jsonb not null default '{}'::jsonb,            -- cart ng customer
  svc text not null default '',                       -- serbisyo (pwedeng i-edit ng technician)
  cat_amt integer not null default 0,                 -- tantiya ayon sa rate guide (pang-reference lang)
  note text not null default '',                      -- mensahe ng customer
  price integer check (price is null or price between 1 and 500000),   -- napagkasunduang presyo ng serbisyo
  tech_note text not null default '',
  status text not null default 'hinihintay'
    check (status in ('hinihintay', 'may_presyo', 'tinanggihan', 'kinansela', 'nai-book')),
  booking_id bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quote_requests_cust on public.quote_requests (customer_id, created_at desc);
create index if not exists quote_requests_tech on public.quote_requests (tech_id, created_at desc);

alter table public.quote_requests enable row level security;
drop policy if exists quote_requests_read on public.quote_requests;
create policy quote_requests_read on public.quote_requests for select to authenticated
  using (auth.uid() = customer_id or auth.uid() = tech_id or public.is_admin());
-- Walang insert/update/delete policy: sa mga function lang sa ibaba dumadaan ang pagbabago.
revoke insert, update, delete on public.quote_requests from anon, authenticated;
grant select on public.quote_requests to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.quote_requests;
exception when duplicate_object then null; end $$;

alter table public.bookings add column if not exists quote_id bigint references public.quote_requests(id);

-- Customer: humingi ng quotation sa isang technician.
create or replace function public.quote_ask(p_tech uuid, p_items jsonb, p_svc text, p_amt integer, p_note text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me public.profiles; t public.profiles; qid bigint;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role <> 'customer' then raise exception 'Customer lang ang pwedeng humingi ng quotation'; end if;
  select * into t from public.profiles where id = p_tech;
  if t.id is null or t.role <> 'technician' then raise exception 'Walang ganitong technician'; end if;
  if p_items is null or jsonb_typeof(p_items->'cart') is distinct from 'array' or jsonb_array_length(p_items->'cart') = 0 then
    raise exception 'Pumili muna ng serbisyo'; end if;
  if char_length(coalesce(trim(p_svc), '')) < 3 then raise exception 'Pumili muna ng serbisyo'; end if;
  if exists (select 1 from public.quote_requests where customer_id = me.id and tech_id = t.id and status in ('hinihintay', 'may_presyo')) then
    raise exception 'May bukas ka pang quotation sa technician na ito';
  end if;
  if (select count(*) from public.quote_requests where customer_id = me.id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Masyadong maraming request ngayong araw. Subukan ulit bukas';
  end if;
  insert into public.quote_requests (customer_id, tech_id, cust_name, tech_name, items, svc, cat_amt, note)
  values (me.id, t.id, me.name, t.name, p_items, left(trim(p_svc), 500), greatest(0, coalesce(p_amt, 0)), left(coalesce(trim(p_note), ''), 500))
  returning id into qid;
  perform public.cf_push(t.id, 'Request ng quotation mula kay ' || public.cf_first(me.name), left(trim(p_svc), 120), './#dash', 'qr' || qid);
  return qid;
end $$;

-- Technician: ilagay ang presyo (at pwedeng i-edit ang serbisyo). Pwedeng palitan habang hindi pa naka-book.
create or replace function public.quote_reply(qid bigint, p_price integer, p_svc text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare q public.quote_requests;
begin
  select * into q from public.quote_requests where id = qid for update;
  if q.id is null or q.tech_id is distinct from auth.uid() then raise exception 'Hindi mo request ito'; end if;
  if q.status not in ('hinihintay', 'may_presyo') then raise exception 'Sarado na ang request na ito'; end if;
  if p_price is null or p_price < 1 or p_price > 500000 then raise exception 'Maglagay ng tamang presyo'; end if;
  if char_length(coalesce(trim(p_svc), '')) < 3 then raise exception 'Ilagay ang serbisyo'; end if;
  update public.quote_requests set price = p_price, svc = left(trim(p_svc), 500), tech_note = left(coalesce(trim(p_note), ''), 500),
    status = 'may_presyo', updated_at = now() where id = qid;
  perform public.cf_push(q.customer_id, 'May presyo na si ' || public.cf_first(q.tech_name) || ': ₱' || to_char(p_price, 'FM999,999,990'),
    left(trim(p_svc), 120) || ' · Buksan para i-book', './', 'qr' || qid);
end $$;

-- Customer: tanggihan o kanselahin ang quotation.
create or replace function public.quote_answer(qid bigint, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare q public.quote_requests;
begin
  select * into q from public.quote_requests where id = qid for update;
  if q.id is null or q.customer_id is distinct from auth.uid() then raise exception 'Hindi mo request ito'; end if;
  if q.status not in ('hinihintay', 'may_presyo') then raise exception 'Sarado na ang request na ito'; end if;
  if ok then raise exception 'I-book ang quotation para tanggapin ito'; end if;
  update public.quote_requests set status = case when q.status = 'hinihintay' then 'kinansela' else 'tinanggihan' end, updated_at = now() where id = qid;
  if q.status = 'may_presyo' then
    perform public.cf_push(q.tech_id, 'Hindi tinanggap ni ' || public.cf_first(q.cust_name) || ' ang quotation', q.svc, './#dash', 'qr' || qid);
  end if;
end $$;

-- Booking mula sa quotation: ang napagkasunduang presyo ang opisyal na presyo.
-- Tumatakbo pagkatapos ng bookings_prep at bookings_site_ins (alphabetical ang ayos ng trigger).
create or replace function public.quote_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare q public.quote_requests;
begin
  if new.quote_id is null then return new; end if;
  if new.warranty_of is not null then new.quote_id := null; return new; end if;
  select * into q from public.quote_requests where id = new.quote_id for update;
  if q.id is null or q.customer_id is distinct from new.customer_id or q.tech_id is distinct from new.tech_id then
    raise exception 'Hindi valid ang quotation';
  end if;
  if q.status <> 'may_presyo' or q.price is null then raise exception 'Wala pang presyo o sarado na ang quotation na ito'; end if;
  new.amt := q.price + coalesce(new.pmo_fee, 0);
  new.svc := q.svc || case when coalesce(new.pmo_fee, 0) > 0 then ' + PMO permit (technician ang kukuha)' else '' end;
  new.discount := least(coalesce(new.discount, 0), new.amt);
  update public.quote_requests set status = 'nai-book', booking_id = new.id, updated_at = now() where id = q.id;
  return new;
end $$;
drop trigger if exists bookings_zquote on public.bookings;
create trigger bookings_zquote before insert on public.bookings
  for each row execute function public.quote_booking_ins();

-- Hindi na mababago ang quote_id pagkatapos ma-book.
create or replace function public.quote_booking_lock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quote_id is distinct from old.quote_id and auth.uid() is not null and not public.is_admin() then
    raise exception 'Bawal baguhin ang bayad ng booking';
  end if;
  return new;
end $$;
drop trigger if exists bookings_zquote_lock on public.bookings;
create trigger bookings_zquote_lock before update on public.bookings
  for each row execute function public.quote_booking_lock();

-- Kapag kinansela o tinanggihan ang booking, mabubuksan ulit ang quotation para ma-book sa iba o sa ibang oras.
create or replace function public.quote_booking_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.quote_id is not null and new.status is distinct from old.status and new.status in ('Kinansela', 'Tinanggihan') then
    update public.quote_requests set status = 'may_presyo', booking_id = null, updated_at = now()
     where id = new.quote_id and booking_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists bookings_zquote_after on public.bookings;
create trigger bookings_zquote_after after update on public.bookings
  for each row execute function public.quote_booking_after();

revoke execute on function public.quote_booking_ins(), public.quote_booking_lock(), public.quote_booking_after() from public, anon, authenticated;
revoke execute on function public.quote_ask(uuid, jsonb, text, integer, text), public.quote_reply(bigint, integer, text, text), public.quote_answer(bigint, boolean) from public, anon;
grant execute on function public.quote_ask(uuid, jsonb, text, integer, text), public.quote_reply(bigint, integer, text, text), public.quote_answer(bigint, boolean) to authenticated;
