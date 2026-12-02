-- CoolFix 035: ₱500 na minimum sa wallet, pag-edit ng serbisyo habang ongoing ang trabaho,
-- mapa ng malapit na customer para sa technician, at incident report ng technician.
-- Patakbuhin PAGKATAPOS ng 034_laptop_computer.sql. Ligtas patakbuhin ulit.

-- ============ 1. WALLET: ₱500 minimum ============
-- topup_min: pinakamababang top-up. wallet_min: pinakamababang balance para makatanggap ng job.
insert into public.settings (key, value) values ('topup_min', '500'::jsonb)
  on conflict (key) do update set value = excluded.value;
insert into public.settings (key, value) values ('wallet_min', '500'::jsonb)
  on conflict (key) do update set value = excluded.value;
insert into public.settings (key, value) values ('wallet_required', 'true'::jsonb)
  on conflict (key) do update set value = excluded.value;

create or replace function public.prep_topup() returns trigger
language plpgsql security definer set search_path = public as $$
declare mn integer := round(public.cf_num('topup_min', 500));
begin
  if new.amt is null or new.amt < mn then
    raise exception 'Ang pinakamababang top-up ay ₱%', mn;
  end if;
  if new.method in ('paymongo', 'xendit') then
    -- Ang server lang (Edge Function na may service role) ang pwedeng gumawa ng online na top-up.
    if auth.uid() is not null then raise exception 'Hindi pwede'; end if;
    new.status := 'naghihintay'; new.proof := ''; new.note := ''; new.pm_payment := ''; new.paid_with := '';
    new.reviewed_at := null; new.reviewed_by := null; new.created_at := now();
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
      raise exception 'Technician lang ang pwedeng mag-top up';
    end if;
    new.tech_id := auth.uid();
    if (select count(*) from public.topups where tech_id = new.tech_id and status = 'sinusuri') >= 3 then
      raise exception 'May 3 top-up ka pang sinusuri. Hintayin muna ang admin';
    end if;
  end if;
  new.ref := upper(regexp_replace(coalesce(new.ref, ''), '[^A-Za-z0-9]', '', 'g'));
  if char_length(new.ref) < 4 then raise exception 'Ilagay ang tamang reference number'; end if;
  if exists (select 1 from public.topups where method = new.method and ref = new.ref and status <> 'tinanggihan') then
    raise exception 'Nagamit na ang reference number na ito';
  end if;
  new.status := 'sinusuri'; new.note := ''; new.reviewed_at := null; new.reviewed_by := null; new.created_at := now();
  new.pm_payment := ''; new.paid_with := '';
  return new;
end $$;
revoke execute on function public.prep_topup() from public, anon, authenticated;

-- Kapag binago ng admin ang minimum o in-on ang "kailangan ng minimum", i-offline agad ang mga kulang ang wallet
-- (para hindi sila mapili ng customer o ng auto-pick).
create or replace function public.wallet_sync_offline() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set online = false
   where role = 'technician' and online and public.wallet_low(id);
  return null;
end $$;
drop trigger if exists settings_wallet_sync on public.settings;
create trigger settings_wallet_sync after insert or update on public.settings
  for each row when (new.key in ('wallet_min', 'wallet_required')) execute function public.wallet_sync_offline();
revoke execute on function public.wallet_sync_offline() from public, anon, authenticated;
update public.profiles set online = false where role = 'technician' and online and public.wallet_low(id);

-- ============ 2. PAG-EDIT NG SERBISYO HABANG ONGOING ============
-- Customer o technician ang magmumungkahi ng bagong listahan ng serbisyo. Kailangang aprubahan ng dalawa
-- bago mapalitan ang serbisyo at presyo ng booking. Sa server kinukuwenta ang presyo (catalog).
create table if not exists public.booking_edits (
  id bigint generated always as identity primary key,
  booking_id bigint not null references public.bookings(id) on delete cascade,
  by_id uuid not null references public.profiles(id) on delete cascade,
  by_role text not null check (by_role in ('customer', 'technician')),
  items jsonb not null,
  old_svc text not null default '',
  new_svc text not null default '',
  old_amt integer not null default 0,
  new_amt integer not null default 0,
  note text not null default '' check (char_length(note) <= 300),
  ok_c boolean not null default false,
  ok_t boolean not null default false,
  status text not null default 'hinihintay' check (status in ('hinihintay', 'aprubado', 'tinanggihan', 'kinansela')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists booking_edits_b on public.booking_edits (booking_id, created_at desc);
create unique index if not exists booking_edits_one_open on public.booking_edits (booking_id) where status = 'hinihintay';
alter table public.booking_edits enable row level security;
drop policy if exists "edits read" on public.booking_edits;
create policy "edits read" on public.booking_edits for select to authenticated using (
  public.is_admin() or exists (select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.customer_id, b.tech_id)));
revoke all on public.booking_edits from anon;
revoke insert, update, delete on public.booking_edits from authenticated;
grant select on public.booking_edits to authenticated;

-- Presyo ng isang listahan ng serbisyo ayon sa catalog: base + other charges (fixed at %).
-- ok_unknown: mga serbisyong wala na sa catalog na papayagan (presyong 0), hal. nasa lumang booking na.
create or replace function public.cf_price(it jsonb, ok_unknown jsonb default '[]'::jsonb, out amt integer, out svc text)
language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb := coalesce((select value from public.settings where key = 'catalog'), '[]'::jsonb);
  oc jsonb := coalesce((select value from public.settings where key = 'other_charges'), '[]'::jsonb);
  x jsonb; c jsonb; o jsonb; price numeric; q integer;
  base numeric := 0; fx numeric := 0; pct numeric := 0; lines text[] := '{}'; ex text[] := '{}';
begin
  if it is null or jsonb_typeof(it->'cart') is distinct from 'array'
     or jsonb_array_length(it->'cart') = 0 or jsonb_array_length(it->'cart') > 30 then
    raise exception 'Pumili ng kahit isang serbisyo';
  end if;
  for x in select * from jsonb_array_elements(it->'cart') loop
    q := case when jsonb_typeof(x->'q') = 'number' then (x->>'q')::numeric::integer end;
    if q is null or q < 1 or q > 200 then raise exception 'Mali ang dami ng serbisyo'; end if;
    c := null; price := null;
    select e into c from jsonb_array_elements(cat) e where e->>'k' = x->>'c' limit 1;
    if c is not null then
      select (s->>1)::numeric into price from jsonb_array_elements(c->'g') g, jsonb_array_elements(g->1) s
       where s->>0 = x->>'n' and jsonb_typeof(s->1) = 'number' limit 1;
    end if;
    if price is null then
      if not exists (select 1 from jsonb_array_elements(ok_unknown) u where u->>'c' = x->>'c' and u->>'n' = x->>'n') then
        raise exception 'Wala na sa listahan ang "%". I-refresh ang page', x->>'n';
      end if;
      price := 0;
    end if;
    base := base + price * q;
    lines := lines || (coalesce(c->>'t', x->>'c') || ': ' || (x->>'n') || case when q > 1 then ' ×' || q else '' end);
  end loop;
  for o in select * from jsonb_array_elements(oc) loop
    if coalesce((o->>'a')::boolean, false) or coalesce((it->'extras') ? (o->>'n'), false) then
      if o->>'k' = 'fixed' and jsonb_typeof(o->'p') = 'number' then fx := fx + (o->>'p')::numeric;
      elsif o->>'k' = 'pct' and jsonb_typeof(o->'p') = 'number' then pct := pct + (o->>'p')::numeric;
      end if;
      if not coalesce((o->>'a')::boolean, false) then ex := ex || (o->>'n'); end if;
    end if;
  end loop;
  amt := round((base + fx) * (1 + pct / 100));
  svc := array_to_string(lines, '; ') || case when cardinality(ex) > 0 then ' + ' || array_to_string(ex, ', ') else '' end;
end $$;

-- Magmungkahi ng bagong listahan ng serbisyo (customer o technician ng booking).
-- Bagong presyo = lumang presyo + (presyo ng bagong listahan − presyo ng lumang listahan), para manatili ang
-- napagkasunduang tawad, PMO permit at iba pang singil.
create or replace function public.edit_ask(bid bigint, p_items jsonb, p_note text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings; me text; t record; nw record; oa integer := 0; os text := ''; ext jsonb; it jsonb; old_cart jsonb; na integer; ns text; eid bigint;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or auth.uid() not in (b.customer_id, b.tech_id) then raise exception 'Hindi mo booking ito'; end if;
  me := case when auth.uid() = b.tech_id then 'technician' else 'customer' end;
  if b.status not in ('Tinanggap', 'Papunta na', 'Dumating na') then
    raise exception 'Pwede lang i-edit ang serbisyo habang ongoing ang booking';
  end if;
  if exists (select 1 from public.booking_edits where booking_id = bid and status = 'hinihintay') then
    raise exception 'May hinihintay pang pagbabago sa serbisyo. Sagutin o bawiin muna iyon';
  end if;
  old_cart := case when jsonb_typeof(b.items->'cart') = 'array' then b.items->'cart' else '[]'::jsonb end;
  ext := case when jsonb_typeof(b.items->'extras') = 'array' then b.items->'extras' else '[]'::jsonb end;
  if p_items is null or jsonb_typeof(p_items->'cart') is distinct from 'array' then raise exception 'Pumili ng kahit isang serbisyo'; end if;
  it := jsonb_build_object('cart', (select coalesce(jsonb_agg(jsonb_build_object('c', x->>'c', 'n', x->>'n', 'q', x->'q')), '[]'::jsonb)
                                     from jsonb_array_elements(p_items->'cart') x), 'extras', ext);
  select * into nw from public.cf_price(it, old_cart);
  if jsonb_array_length(old_cart) > 0 then
    select p.amt, p.svc into oa, os from public.cf_price(jsonb_build_object('cart', old_cart, 'extras', ext), old_cart) p;
  end if;
  if nw.svc = os then raise exception 'Walang binago sa serbisyo'; end if;
  na := greatest(case when b.warranty_of is null then 1 else 0 end, b.amt + nw.amt - oa);
  ns := case when b.warranty_of is not null then 'Warranty: ' else '' end || nw.svc
        || case when b.svc like '%PMO permit (technician ang kukuha)%' then ' + PMO permit (technician ang kukuha)' else '' end;
  select cert_type, doc_status into t from public.profiles where id = b.tech_id;
  if (ns ilike '%Aircon Install%' or exists (
        select 1 from jsonb_array_elements_text(coalesce((select value from public.settings where key = 'nc2_only'), '[]'::jsonb)) y
        where position(lower(y) in lower(ns)) > 0))
     and not (t.cert_type = 'nc2' and t.doc_status = 'aprubado') then
    raise exception 'NC II certified na technician lang ang pwede sa serbisyong ito';
  end if;
  insert into public.booking_edits (booking_id, by_id, by_role, items, old_svc, new_svc, old_amt, new_amt, note, ok_c, ok_t)
  values (bid, auth.uid(), me, it, b.svc, ns, b.amt, na, left(coalesce(trim(p_note), ''), 300), me = 'customer', me = 'technician')
  returning id into eid;
  perform public.cf_push(case when me = 'customer' then b.tech_id else b.customer_id end,
    'May binagong serbisyo sa booking ' || b.code, 'Bagong total ng serbisyo: ₱' || na || '. Buksan para aprubahan.', './#b=' || b.id, 'e' || b.id);
  return eid;
end $$;

-- Sagot sa mungkahi: aprubahan (ok = true) o tanggihan/bawiin (ok = false).
create or replace function public.edit_answer(eid bigint, ok boolean) returns text
language plpgsql security definer set search_path = public as $$
declare e public.booking_edits; b public.bookings; me text;
begin
  select * into e from public.booking_edits where id = eid for update;
  if e.id is null then raise exception 'Walang ganitong pagbabago'; end if;
  select * into b from public.bookings where id = e.booking_id for update;
  if auth.uid() not in (b.customer_id, b.tech_id) then raise exception 'Hindi mo booking ito'; end if;
  if e.status <> 'hinihintay' then raise exception 'Nasagot na ang pagbabagong ito'; end if;
  me := case when auth.uid() = b.tech_id then 'technician' else 'customer' end;
  if not ok then
    update public.booking_edits set status = case when me = e.by_role then 'kinansela' else 'tinanggihan' end, decided_at = now() where id = eid;
    if me <> e.by_role then
      perform public.cf_push(e.by_id, 'Hindi inaprubahan ang pagbabago sa serbisyo', b.code, './#b=' || b.id, 'e' || b.id);
    end if;
    return 'hindi';
  end if;
  if b.status not in ('Tinanggap', 'Papunta na', 'Dumating na') then raise exception 'Hindi na ongoing ang booking'; end if;
  if b.svc is distinct from e.old_svc or b.amt is distinct from e.old_amt then
    update public.booking_edits set status = 'kinansela', decided_at = now() where id = eid;
    raise exception 'Nagbago na ang booking. Gumawa ulit ng pagbabago';
  end if;
  if me = 'customer' then e.ok_c := true; else e.ok_t := true; end if;
  if not (e.ok_c and e.ok_t) then
    update public.booking_edits set ok_c = e.ok_c, ok_t = e.ok_t where id = eid;
    return 'hinihintay';
  end if;
  update public.booking_edits set ok_c = true, ok_t = true, status = 'aprubado', decided_at = now() where id = eid;
  perform set_config('coolfix.rpc', '1', true);
  perform set_config('coolfix.edit', '1', true);
  update public.bookings set items = e.items, svc = e.new_svc, amt = e.new_amt where id = b.id;
  perform set_config('coolfix.edit', '', true);
  perform set_config('coolfix.rpc', '', true);
  perform public.cf_push(e.by_id, 'Inaprubahan ang bagong serbisyo', b.code || ' · ₱' || e.new_amt, './#b=' || b.id, 'e' || b.id);
  return 'aprubado';
end $$;

-- Pinapayagan ang pagpalit ng amt at svc kapag galing sa edit_answer lang.
create or replace function public.guard_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare ed boolean := coalesce(current_setting('coolfix.edit', true), '') = '1';
begin
  if public.is_admin() then new.updated_at := now(); return new; end if;
  if new.customer_id <> old.customer_id or new.tech_id <> old.tech_id
     or (not ed and (new.amt <> old.amt or new.svc <> old.svc))
     or new.booking_fee <> old.booking_fee
     or new.sched_at is distinct from old.sched_at then
    raise exception 'Bawal baguhin ang detalye ng booking';
  end if;
  if auth.uid() = old.tech_id then
    if not (new.status in ('Tinanggap','Papunta na','Dumating na','Natapos','Tinanggihan')) then
      raise exception 'Bawal ang status na ito';
    end if;
  elsif auth.uid() = old.customer_id then
    if new.status <> old.status and not (new.status = 'Kinansela' and old.status in ('Bago','Tinanggap','Papunta na')) then
      raise exception 'Pwede lang i-cancel ang booking bago dumating ang technician';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Bawal tapusin ang job habang may hinihintay na pagbabago; isinasara ang mungkahi kapag kinansela ang booking.
create or replace function public.edit_booking_chk() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'Natapos' and exists (select 1 from public.booking_edits where booking_id = new.id and status = 'hinihintay') then
      raise exception 'May hinihintay pang pagbabago sa serbisyo. Aprubahan o bawiin muna';
    end if;
    if new.status in ('Kinansela', 'Tinanggihan') then
      update public.booking_edits set status = 'kinansela', decided_at = now() where booking_id = new.id and status = 'hinihintay';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_edit_chk on public.bookings;
create trigger bookings_edit_chk before update on public.bookings for each row execute function public.edit_booking_chk();

revoke execute on function public.cf_price(jsonb, jsonb), public.guard_booking(), public.edit_booking_chk() from public, anon, authenticated;
revoke execute on function public.edit_ask(bigint, jsonb, text), public.edit_answer(bigint, boolean) from public, anon;
grant execute on function public.edit_ask(bigint, jsonb, text), public.edit_answer(bigint, boolean) to authenticated;

-- ============ 4. MAPA NG MALAPIT NA CUSTOMER (para sa technician) ============
-- Huling lokasyon ng customer habang bukas ang app. Pinapaikli sa ~110 m bago i-save.
create table if not exists public.cust_pings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  seen_at timestamptz not null default now()
);
alter table public.cust_pings enable row level security;
revoke all on public.cust_pings from anon, authenticated;   -- sa function lang dumadaan

create or replace function public.cust_ping(la double precision, ln double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'customer') then return; end if;
  if la is null or ln is null or la not between 4 and 22 or ln not between 115 and 128 then return; end if;   -- Pilipinas lang
  insert into public.cust_pings (user_id, lat, lng, seen_at) values (auth.uid(), round(la::numeric, 3), round(ln::numeric, 3), now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, seen_at = now();
end $$;

-- Para sa technician: tinatayang lugar (grid na ~500 m) at bilang ng customer na aktibo sa app nitong huling oras.
-- Walang pangalan, ID o eksaktong lokasyon.
create or replace function public.near_customers(la double precision, ln double precision, km double precision default 10)
returns table (lat double precision, lng double precision, n integer, mins integer)
language plpgsql stable security definer set search_path = public as $$
declare r double precision := least(greatest(coalesce(km, 10), 1), 25);
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
    raise exception 'Technician lang ang makakakita nito';
  end if;
  if la is null or ln is null then return; end if;
  return query
    select (floor(p.lat / 0.005) * 0.005 + 0.0025)::double precision, (floor(p.lng / 0.005) * 0.005 + 0.0025)::double precision,
           count(*)::integer, min(extract(epoch from now() - p.seen_at) / 60)::integer
    from public.cust_pings p
    where p.seen_at > now() - interval '60 minutes' and p.user_id <> auth.uid()
      and 6371 * 2 * asin(sqrt(power(sin(radians(p.lat - la) / 2), 2)
          + cos(radians(la)) * cos(radians(p.lat)) * power(sin(radians(p.lng - ln) / 2), 2))) <= r
    group by 1, 2;
end $$;
revoke execute on function public.cust_ping(double precision, double precision), public.near_customers(double precision, double precision, double precision) from public, anon;
grant execute on function public.cust_ping(double precision, double precision), public.near_customers(double precision, double precision, double precision) to authenticated;

-- ============ 5. INCIDENT REPORT NG TECHNICIAN ============
alter table public.reports add column if not exists kind text not null default 'cs';
alter table public.reports add column if not exists files jsonb not null default '[]'::jsonb;
alter table public.reports add column if not exists happened_at timestamptz;
alter table public.reports add column if not exists place text not null default '';
alter table public.reports drop constraint if exists reports_kind_check;
alter table public.reports add constraint reports_kind_check check (kind in ('cs', 'incident'));
alter table public.reports drop constraint if exists reports_cat_check;
alter table public.reports add constraint reports_cat_check check (cat in ('technician', 'bayad', 'app', 'kaligtasan', 'iba', 'aksidente', 'pinsala', 'customer', 'nawala'));
alter table public.reports drop constraint if exists reports_files_check;
alter table public.reports add constraint reports_files_check check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 5 and char_length(place) <= 200);

-- Sariling folder lang ang file, at technician lang ang pwedeng gumawa ng incident report.
create or replace function public.report_files_ok() returns trigger
language plpgsql security definer set search_path = public as $$
declare f jsonb;
begin
  for f in select * from jsonb_array_elements(new.files) loop
    if coalesce(f->>'path', '') not like new.reporter_id::text || '/%' then raise exception 'Hindi valid ang file'; end if;
  end loop;
  if new.kind = 'incident' and not exists (select 1 from public.profiles where id = new.reporter_id and role = 'technician') then
    raise exception 'Technician lang ang pwedeng gumawa ng incident report';
  end if;
  return new;
end $$;
drop trigger if exists reports_files on public.reports;
create trigger reports_files before insert on public.reports for each row execute function public.report_files_ok();
revoke execute on function public.report_files_ok() from public, anon, authenticated;

-- Hanggang 50 MB bawat file (para sa video), at mas maraming uri ng file.
update storage.buckets set file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif','application/pdf',
    'video/mp4','video/quicktime','video/webm','video/3gpp','text/plain',
    'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
where id = 'reports';

-- ============ REALTIME ============
do $$ begin
  begin alter publication supabase_realtime add table public.booking_edits; exception when others then null; end;
end $$;
