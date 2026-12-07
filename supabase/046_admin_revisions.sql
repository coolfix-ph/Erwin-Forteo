-- CoolFix 046: admin revisions (Disyembre 2026).
--  A. Magkaibang presyo sa Metro Manila at Probinsya (settings 'catalog' = Metro Manila, 'catalog_prov' = Probinsya).
--     Ang server ang nagpapasya kung aling listahan base sa pin/address ng booking, at ito ang naglalagay ng presyo.
--  B. Ban / Pause ng account ng technician (profiles.acct_status). Kapareho ng 050 ng technician thread;
--     ligtas kahit alin ang maunang patakbuhin.
--  C. Pagbura ng kahit anong technician. Naiiwan ang booking history (tech_id = null, nandoon pa rin ang pangalan).
--  D. Cashbond ng technician (default ₱2,000, naka-OFF). Kapag naka-ON, hindi makakapag-online o ma-book ang kulang.
--  E. VRV/VRF request for quotation (table rfq) papunta sa admin.
-- Ligtas itong patakbuhin nang higit sa isang beses.

-- ===== A. Metro Manila vs Probinsya =====
-- Kopya muna ng kasalukuyang listahan; i-edit ng admin sa tab na Serbisyo → Probinsya.
insert into public.settings (key, value)
select 'catalog_prov', value from public.settings where key = 'catalog'
on conflict (key) do nothing;

alter table public.bookings add column if not exists region text not null default 'mm';

-- 'mm' kung nasa Metro Manila ang pin (o sinasabi ng address), 'prov' kung hindi.
-- Kapareho ng rgOf() sa app.js.
create or replace function public.cf_region(addr text, la double precision, ln double precision) returns text
language plpgsql immutable set search_path = public as $$
declare
  a text := lower(coalesce(addr, ''));
  -- Balangkas ng NCR (lat, lng), sunod-sunod paikot.
  p double precision[] := array[
    [14.780,121.030],[14.780,121.060],[14.770,121.080],[14.750,121.090],[14.730,121.100],[14.700,121.110],
    [14.670,121.130],[14.640,121.130],[14.620,121.110],[14.600,121.105],[14.580,121.110],[14.560,121.110],
    [14.540,121.105],[14.510,121.100],[14.480,121.070],[14.450,121.060],[14.420,121.055],[14.380,121.065],
    [14.355,121.050],[14.360,121.020],[14.400,120.990],[14.420,120.980],[14.440,120.975],[14.460,120.960],
    [14.475,120.965],[14.500,120.975],[14.535,120.975],[14.570,120.975],[14.620,120.955],[14.650,120.935],
    [14.670,120.915],[14.720,120.930],[14.745,120.950],[14.760,120.970],[14.765,121.000]];
  n int := array_length(p, 1); i int; j int; inside boolean := false;
begin
  if a ~ '(metro manila|\mncr\M|national capital region)' then return 'mm'; end if;
  if la is not null and ln is not null then
    j := n;
    for i in 1..n loop
      if ((p[i][1] > la) <> (p[j][1] > la))
         and (ln < (p[j][2] - p[i][2]) * (la - p[i][1]) / (p[j][1] - p[i][1]) + p[i][2]) then
        inside := not inside;
      end if;
      j := i;
    end loop;
    return case when inside then 'mm' else 'prov' end;
  end if;
  if a ~ '\m(cavite|rizal|bulacan|laguna|batangas|pampanga|bataan|tarlac|nueva ecija|zambales|quezon province|pangasinan|cebu|davao|iloilo|bacolod|negros|bohol|leyte|samar|palawan|mindoro|albay|camarines|sorsogon|isabela|cagayan|benguet|baguio|ilocos|la union|aurora|marinduque|romblon|masbate|antique|capiz|aklan|zamboanga|misamis|bukidnon|lanao|cotabato|sultan kudarat|sarangani|agusan|surigao|basilan|sulu|tawi)\M'
  then return 'prov'; end if;
  return 'mm';
end $$;

-- Presyo mula sa tamang listahan: it->>'rg' = 'prov' → catalog_prov.
create or replace function public.cf_price(it jsonb, ok_unknown jsonb default '[]'::jsonb, out amt integer, out svc text)
language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb := coalesce(case when it->>'rg' = 'prov' then (select value from public.settings where key = 'catalog_prov') end,
                        (select value from public.settings where key = 'catalog'), '[]'::jsonb);
  oc jsonb := coalesce((select value from public.settings where key = 'other_charges'), '[]'::jsonb);
  cart jsonb := case when jsonb_typeof(it->'cart') = 'array' then it->'cart' else '[]'::jsonb end;
  cu jsonb := case when jsonb_typeof(it->'custom') = 'array' then it->'custom' else '[]'::jsonb end;
  x jsonb; c jsonb; sv jsonb; o jsonb; price numeric; q numeric; kg boolean; cp integer; cn text;
  base numeric := 0; fx numeric := 0; pct numeric := 0; cus integer := 0; lines text[] := '{}'; ex text[] := '{}';
begin
  if jsonb_array_length(cart) + jsonb_array_length(cu) = 0 then raise exception 'Pumili ng kahit isang serbisyo'; end if;
  if jsonb_array_length(cart) > 30 or jsonb_array_length(cu) > 15 then raise exception 'Masyadong maraming serbisyo'; end if;
  for x in select * from jsonb_array_elements(cart) loop
    q := case when jsonb_typeof(x->'q') = 'number' then (x->>'q')::numeric end;
    c := null; sv := null; price := null;
    select e into c from jsonb_array_elements(cat) e where e->>'k' = x->>'c' limit 1;
    if c is not null then
      select s into sv from jsonb_array_elements(c->'g') g, jsonb_array_elements(g->1) s
       where s->>0 = x->>'n' and jsonb_typeof(s->1) = 'number' limit 1;
      price := (sv->>1)::numeric;
    end if;
    kg := coalesce(sv->>2, '') = 'kg';
    if q is null or (kg and (q < 0.1 or q > 50 or q * 10 <> trunc(q * 10)))
       or (not kg and (q < 1 or q > 200 or q <> trunc(q))) then
      raise exception 'Mali ang dami ng serbisyo';
    end if;
    if price is null then
      if not exists (select 1 from jsonb_array_elements(ok_unknown) u where u->>'c' = x->>'c' and u->>'n' = x->>'n') then
        raise exception 'Wala na sa listahan ang "%". I-refresh ang page', x->>'n';
      end if;
      price := 0;
    end if;
    base := base + price * q;
    lines := lines || (coalesce(c->>'t', x->>'c') || ': ' || (x->>'n')
      || case when kg then ' · ' || trim(to_char(q, 'FM990.0')) || ' kg' when q > 1 then ' ×' || q::integer else '' end);
  end loop;
  for x in select * from jsonb_array_elements(cu) loop
    cn := trim(coalesce(x->>'n', ''));
    cp := case when jsonb_typeof(x->'p') = 'number' and (x->>'p')::numeric = trunc((x->>'p')::numeric) then (x->>'p')::numeric::integer end;
    if char_length(cn) < 2 or char_length(cn) > 80 then raise exception 'Ilagay ang pangalan ng dagdag na trabaho'; end if;
    if cp is null or cp < 1 or cp > 200000 then raise exception 'Mali ang presyo ng "%"', cn; end if;
    cus := cus + cp;
    lines := lines || ('Dagdag na trabaho: ' || cn || ' (₱' || to_char(cp, 'FM999,999,990') || ')');
  end loop;
  for o in select * from jsonb_array_elements(oc) loop
    if coalesce((o->>'a')::boolean, false) or coalesce((it->'extras') ? (o->>'n'), false) then
      if o->>'k' = 'fixed' and jsonb_typeof(o->'p') = 'number' then fx := fx + (o->>'p')::numeric;
      elsif o->>'k' = 'pct' and jsonb_typeof(o->'p') = 'number' then pct := pct + (o->>'p')::numeric;
      end if;
      if not coalesce((o->>'a')::boolean, false) then ex := ex || (o->>'n'); end if;
    end if;
  end loop;
  amt := round((base + fx) * (1 + pct / 100)) + cus;
  svc := array_to_string(lines, '; ') || case when cardinality(ex) > 0 then ' + ' || array_to_string(ex, ', ') else '' end;
end $$;
revoke execute on function public.cf_price(jsonb, jsonb) from public, anon, authenticated;

-- Tumatakbo pagkatapos ng prep_booking (bookings_prep < bookings_region ayon sa pangalan).
-- Hindi binabago ang prep_booking, para hindi magbanggaan sa ibang migration.
create or replace function public.region_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare r text; pr record; p public.promo_codes; cust record;
begin
  if new.warranty_of is not null then
    new.region := coalesce((select region from public.bookings where id = new.warranty_of), 'mm');
    return new;
  end if;
  if public.cashbond_low(new.tech_id) then
    raise exception 'Hindi available ngayon ang technician na ito. Pumili ng iba';
  end if;
  select addr, lat, lng into cust from public.profiles where id = new.customer_id;
  r := public.cf_region(coalesce(nullif(new.address, ''), cust.addr), coalesce(new.cust_lat, cust.lat), coalesce(new.cust_lng, cust.lng));
  new.region := r;
  new.items := case when jsonb_typeof(new.items) = 'object' then new.items else '{}'::jsonb end || jsonb_build_object('rg', r);
  if r = 'prov' and jsonb_typeof(new.items->'cart') = 'array' then
    select * into pr from public.cf_price(new.items);
    new.amt := pr.amt; new.svc := pr.svc;
    -- Ibalik ang discount ayon sa bagong presyo.
    if new.promo not in ('', 'CREDIT') then
      select * into p from public.promo_codes where code = new.promo;
      if p.kind = 'pct' then new.discount := round(new.amt * p.value / 100.0)::integer; end if;
    end if;
    new.discount := least(greatest(coalesce(new.discount, 0), 0), new.amt);
  end if;
  return new;
end $$;

-- ===== B. Ban / Pause =====
-- Kapareho ng definition sa 050_tech_signup_guard.sql (technician thread). Ang 050 ang may-ari ng
-- blocked_identities at ng pagharang sa sign-up.
alter table public.profiles add column if not exists acct_status text not null default 'active'
  check (acct_status in ('active', 'paused', 'banned'));
alter table public.profiles add column if not exists acct_note text not null default '';

-- Admin lang: ban, pause o ibalik. Ina-offline agad ang technician.
create or replace function public.admin_set_acct(t uuid, st text, note text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng gumawa nito'; end if;
  if st not in ('active', 'paused', 'banned') then raise exception 'Mali ang status'; end if;
  update public.profiles set acct_status = st, acct_note = left(coalesce(trim(note), ''), 300),
    online = case when st = 'active' then online else false end
  where id = t and role in ('technician', 'customer');
  if not found then raise exception 'Wala nang ganitong account'; end if;
  perform public.cf_push(t, case st when 'banned' then 'Na-ban ang CoolFix account mo' when 'paused' then 'Naka-pause ang CoolFix account mo' else 'Aktibo na ulit ang CoolFix account mo' end,
    case when st = 'active' then 'Pwede ka nang mag-online ulit.'
         else 'Para sa reactivation, ' || coalesce('mag-email sa ' || nullif((select value #>> '{}' from public.settings where key = 'support_email'), '') || ' o ', '')
              || 'mag-message sa Facebook page ng CoolFix.' end,
    './', 'acct');
end $$;
revoke execute on function public.admin_set_acct(uuid, text, text) from public, anon;
grant execute on function public.admin_set_acct(uuid, text, text) to authenticated;

-- ===== C. Pagbura ng technician =====
-- Hindi na binubura ang booking history kasama ng account: tech_id = null, naiiwan ang tech_name.
alter table public.bookings alter column tech_id drop not null;
alter table public.bookings drop constraint if exists bookings_tech_id_fkey;
alter table public.bookings add constraint bookings_tech_id_fkey foreign key (tech_id) references public.profiles(id) on delete set null;

create or replace function public.admin_delete_tech(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng magbura ng account'; end if;
  select * into p from public.profiles where id = t;
  if p.id is null then raise exception 'Wala nang ganitong account'; end if;
  if p.role <> 'technician' then raise exception 'Technician lang ang pwedeng burahin dito'; end if;
  if exists (select 1 from public.bookings b where b.tech_id = t and b.status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na')) then
    raise exception 'May aktibong booking pa ang technician na ito. Hintaying matapos o ma-cancel muna';
  end if;
  delete from auth.users where id = t;
end $$;
revoke execute on function public.admin_delete_tech(uuid) from public, anon;
grant execute on function public.admin_delete_tech(uuid) to authenticated;

-- ===== D. Cashbond =====
insert into public.settings (key, value) values ('cashbond_on', 'false'::jsonb), ('cashbond_min', '2000'::jsonb)
on conflict (key) do nothing;

create table if not exists public.cashbonds (
  id bigint generated always as identity primary key,
  tech_id uuid not null references public.profiles(id) on delete cascade,
  amt integer not null check (amt <> 0 and abs(amt) <= 100000),
  note text not null default '',
  by_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists cashbonds_tech on public.cashbonds (tech_id, created_at desc);
alter table public.cashbonds enable row level security;
drop policy if exists "cashbonds read" on public.cashbonds;
create policy "cashbonds read" on public.cashbonds for select using (tech_id = auth.uid() or public.is_admin());
-- Walang insert/update policy: sa admin_cashbond() lang dumadaan.

create or replace function public.cashbond_bal(t uuid) returns integer
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amt), 0)::integer from public.cashbonds where tech_id = t
$$;
create or replace function public.cashbond_low(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.cf_bool('cashbond_on', false) and public.cashbond_bal(t) < public.cf_num('cashbond_min', 2000)
$$;
grant execute on function public.cashbond_bal(uuid), public.cashbond_low(uuid) to authenticated;

create or replace function public.admin_cashbond(t uuid, a integer, why text default '') returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng gumawa nito'; end if;
  if not exists (select 1 from public.profiles where id = t and role = 'technician') then raise exception 'Walang ganitong technician'; end if;
  if a is null or a = 0 or abs(a) > 100000 then raise exception 'Mali ang halaga'; end if;
  if public.cashbond_bal(t) + a < 0 then raise exception 'Hindi pwedeng bumaba sa ₱0 ang cashbond'; end if;
  insert into public.cashbonds (tech_id, amt, note, by_id) values (t, a, left(coalesce(trim(why), ''), 200), auth.uid());
  return public.cashbond_bal(t);
end $$;
revoke execute on function public.admin_cashbond(uuid, integer, text) from public, anon;
grant execute on function public.admin_cashbond(uuid, integer, text) to authenticated;

-- Hindi makakapag-online ang technician na kulang ang cashbond (kapag naka-ON).
create or replace function public.cashbond_online() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and new.role = 'technician'
     and new.online and not old.online and public.cashbond_low(new.id) then
    raise exception 'Kulang ang cashbond mo (minimum ₱%). Makipag-ugnayan sa CoolFix', round(public.cf_num('cashbond_min', 2000));
  end if;
  return new;
end $$;
drop trigger if exists profiles_cashbond on public.profiles;
create trigger profiles_cashbond before update on public.profiles for each row execute function public.cashbond_online();

drop trigger if exists bookings_region on public.bookings;
create trigger bookings_region before insert on public.bookings for each row execute function public.region_booking();
revoke execute on function public.region_booking(), public.cashbond_online() from public, anon, authenticated;

-- ===== E. VRV/VRF request for quotation =====
create table if not exists public.rfq (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  cust_name text not null default '',
  phone text not null default '',
  kind text not null default 'VRV/VRF',
  details text not null default '' check (char_length(details) <= 2000),
  address text not null default '' check (char_length(address) <= 300),
  lat double precision, lng double precision,
  status text not null default 'bago' check (status in ('bago', 'nakita', 'na-quote', 'sarado')),
  quote_amt integer check (quote_amt is null or quote_amt between 0 and 100000000),
  admin_note text not null default '' check (char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rfq_status on public.rfq (status, created_at desc);
alter table public.rfq enable row level security;
drop policy if exists "rfq read" on public.rfq;
create policy "rfq read" on public.rfq for select using (customer_id = auth.uid() or public.is_admin());
drop policy if exists "rfq insert" on public.rfq;
create policy "rfq insert" on public.rfq for insert with check (customer_id = auth.uid());
drop policy if exists "rfq admin" on public.rfq;
create policy "rfq admin" on public.rfq for update using (public.is_admin()) with check (public.is_admin());

create or replace function public.rfq_prep() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.rfq where customer_id = new.customer_id and created_at > now() - interval '1 day') >= 5 then
      raise exception 'Masyadong maraming request ngayong araw. Subukan ulit bukas';
    end if;
    if char_length(trim(new.details)) < 10 then raise exception 'Ilarawan ang kailangan mo (kahit 10 letra)'; end if;
    new.cust_name := coalesce((select name from public.profiles where id = new.customer_id), '');
    new.phone := left(coalesce(trim(new.phone), ''), 20);
    new.kind := case when new.kind in ('VRV/VRF', 'Chiller', 'Iba pang commercial') then new.kind else 'VRV/VRF' end;
    new.status := 'bago'; new.quote_amt := null; new.admin_note := ''; new.created_at := now();
  else
    new.customer_id := old.customer_id; new.cust_name := old.cust_name; new.created_at := old.created_at;
    new.details := old.details; new.address := old.address; new.kind := old.kind; new.phone := old.phone;
    if new.status <> old.status or new.admin_note <> old.admin_note or new.quote_amt is distinct from old.quote_amt then
      perform public.cf_push(new.customer_id, 'May sagot ang CoolFix sa quotation request mo',
        case when new.quote_amt is not null then 'Quotation: ₱' || to_char(new.quote_amt, 'FM999,999,990') || '. ' else '' end || left(new.admin_note, 150),
        './', 'rfq' || new.id);
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rfq_prep on public.rfq;
create trigger rfq_prep before insert or update on public.rfq for each row execute function public.rfq_prep();
revoke execute on function public.rfq_prep() from public, anon, authenticated;

do $$ begin
  alter publication supabase_realtime add table public.rfq;
exception when others then null; end $$;

-- Suriin:
select (select count(*) from public.settings where key = 'catalog_prov') as may_catalog_prov,
       public.cf_region('Makati, Metro Manila', null, null) as makati,
       public.cf_region('', 14.5547, 121.0244) as makati_pin,
       public.cf_region('', 14.4296, 120.9367) as bacoor_pin,
       public.cf_region('Antipolo, Rizal', null, null) as antipolo;
