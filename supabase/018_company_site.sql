-- CoolFix 018: company accounts, condo/subdivision (parking at PMO permit), warranty ayon sa serbisyo,
-- at window type na inverter / non-inverter. Ligtas patakbuhin ulit. Kailangan muna ang 017_engagement.sql.

-- ============ 1) COMPANY ACCOUNTS ============
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('customer', 'technician', 'admin', 'company'));

create table if not exists public.companies (
  id uuid primary key references public.profiles(id) on delete cascade,   -- = account ng may-ari
  name text not null check (char_length(name) between 2 and 80),
  reg_no text not null default '',                                         -- DTI o SEC registration no.
  addr text not null default '',
  status text not null default 'sinusuri' check (status in ('sinusuri', 'aprubado', 'tinanggihan')),
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.companies enable row level security;
drop policy if exists "companies read own or admin" on public.companies;
create policy "companies read own or admin" on public.companies for select to authenticated
  using (id = auth.uid() or public.is_admin());
drop policy if exists "companies admin update" on public.companies;
create policy "companies admin update" on public.companies for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke insert, delete, truncate, trigger, references on public.companies from anon, authenticated;

-- Technician na under ng company. company_ok = kinumpirma ng company; company_since = kailan kinumpirma.
alter table public.profiles add column if not exists company_id uuid references public.companies(id) on delete set null;
alter table public.profiles add column if not exists company_name text not null default '';
alter table public.profiles add column if not exists company_ok boolean not null default false;
alter table public.profiles add column if not exists company_since timestamptz;
create index if not exists profiles_company_idx on public.profiles (company_id);

-- Sa RPC lang (o admin) pwedeng baguhin ang company ng technician.
create or replace function public.lock_profile_company() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() or coalesce(current_setting('coolfix.rpc', true), '') = '1' then return new; end if;
  if new.company_id is distinct from old.company_id or new.company_name is distinct from old.company_name
     or new.company_ok is distinct from old.company_ok or new.company_since is distinct from old.company_since then
    raise exception 'Gamitin ang Account page para baguhin ang company';
  end if;
  return new;
end $$;
drop trigger if exists profiles_company on public.profiles;
create trigger profiles_company before update on public.profiles
  for each row execute function public.lock_profile_company();

-- Sign-up: customer, technician (pwedeng under ng company) o company.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := case when m->>'role' in ('technician', 'company') then m->>'role' else 'customer' end;
  co public.companies; cid uuid; cn text := left(trim(coalesce(m->>'company_name', '')), 80);
begin
  if r = 'technician' and coalesce(m->>'company_id', '') ~ '^[0-9a-fA-F-]{36}$' then
    select * into co from public.companies where id = (m->>'company_id')::uuid and status = 'aprubado';
    if co.id is not null then cid := co.id; cn := co.name; end if;
  end if;
  insert into public.profiles (id, role, name, email, phone, addr, services, google, cert_type, company_id, company_name)
  values (
    new.id, r,
    coalesce(m->>'name', m->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(m->>'phone', ''),
    coalesce(m->>'addr', ''),
    case when r = 'technician' then coalesce(array(select jsonb_array_elements_text(m->'services')), '{}') else '{}' end,
    coalesce(new.raw_app_meta_data->>'provider', '') = 'google',
    case when r = 'technician' and m->>'cert_type' in ('nc2', 'dti_bir') then m->>'cert_type' end,
    cid,
    case when r = 'technician' then coalesce(cn, '') else '' end
  )
  on conflict (id) do nothing;
  if r = 'company' then
    insert into public.companies (id, name, reg_no, addr)
    values (new.id, coalesce(nullif(left(trim(coalesce(m->>'company', '')), 80), ''), 'Company'),
            left(trim(coalesce(m->>'reg_no', '')), 40), left(trim(coalesce(m->>'addr', '')), 200))
    on conflict (id) do nothing;
  end if;
  if cid is not null then
    begin
      perform public.cf_push(cid, 'May technician na gustong sumali sa ' || co.name,
        coalesce(m->>'name', 'Isang technician') || ' · Buksan ang CoolFix para kumpirmahin', './', 'co');
    exception when others then null;
    end;
  end if;
  return new;
end $$;

-- Listahan ng aprubadong company (para sa sign-up ng technician, kahit hindi pa naka-log in).
create or replace function public.company_list() returns table (id uuid, name text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name from public.companies c where c.status = 'aprubado' order by lower(c.name)
$$;

-- Technician: piliin o alisin ang company. Babalik sa "hinihintay ang kumpirmasyon".
create or replace function public.set_my_company(cid uuid, cname text default '') returns void
language plpgsql security definer set search_path = public as $$
declare co public.companies;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
    raise exception 'Para lang sa technician ito';
  end if;
  if cid is not null then
    select * into co from public.companies where id = cid and status = 'aprubado';
    if co.id is null then raise exception 'Walang ganitong company'; end if;
  end if;
  perform set_config('coolfix.rpc', '1', true);
  update public.profiles set company_id = co.id,
    company_name = coalesce(co.name, left(trim(coalesce(cname, '')), 80)),
    company_ok = false, company_since = null
  where id = auth.uid();
  if co.id is not null then
    begin
      perform public.cf_push(co.id, 'May technician na gustong sumali sa ' || co.name,
        (select name from public.profiles where id = auth.uid()) || ' · Buksan ang CoolFix para kumpirmahin', './', 'co');
    exception when others then null;
    end;
  end if;
end $$;

-- Company: kumpirmahin (ok = true) o tanggihan/alisin (ok = false) ang technician.
create or replace function public.company_answer(t uuid, ok boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  perform set_config('coolfix.rpc', '1', true);
  update public.profiles set
    company_ok = ok,
    company_since = case when ok then coalesce(company_since, now()) end,
    company_id = case when ok then company_id end,
    company_name = case when ok then company_name else '' end
  where id = t and company_id = auth.uid() and role = 'technician';
  if not found then raise exception 'Wala ang technician na ito sa company mo'; end if;
end $$;

-- Dashboard ng company: mga technician at mga natapos na trabaho (mula nang kinumpirma sila).
create or replace function public.company_dash() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.companies;
begin
  select * into c from public.companies where id = auth.uid();
  if c.id is null then raise exception 'Hindi company account ito'; end if;
  return jsonb_build_object(
    'company', to_jsonb(c),
    'techs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'phone', case when p.company_ok then p.phone else '' end,
        'online', p.online, 'doc_status', p.doc_status, 'cert_type', p.cert_type, 'services', p.services,
        'ok', p.company_ok, 'since', p.company_since, 'created_at', p.created_at,
        'done', (select count(*) from public.bookings b where b.tech_id = p.id and b.status = 'Natapos' and p.company_ok and b.done_at >= p.company_since),
        'active', (select count(*) from public.bookings b where b.tech_id = p.id and p.company_ok and b.status in ('Bago','Tinanggap','Papunta na','Dumating na')),
        'gross', (select coalesce(sum(b.final_amt), 0) from public.bookings b where b.tech_id = p.id and b.status = 'Natapos' and p.company_ok and b.done_at >= p.company_since),
        'rating', (select round(avg(b.rating)::numeric, 1) from public.bookings b where b.tech_id = p.id and b.rating is not null and p.company_ok and b.done_at >= p.company_since)
      ) order by p.company_ok, p.name)
      from public.profiles p where p.company_id = c.id and p.role = 'technician'), '[]'::jsonb),
    'jobs', coalesce((
      select jsonb_agg(j order by j->>'done_at' desc) from (
        select jsonb_build_object('id', b.id, 'code', b.code, 'done_at', b.done_at, 'svc', b.svc, 'tech_id', b.tech_id,
          'tech_name', b.tech_name, 'cust', public.cf_first(b.cust_name), 'amt', b.final_amt,
          'total', b.final_amt + b.booking_fee - b.discount, 'rating', b.rating,
          'warranty', b.warranty_of is not null, 'warranty_until', b.warranty_until) j
        from public.bookings b join public.profiles p on p.id = b.tech_id
        where p.company_id = c.id and p.company_ok and b.status = 'Natapos' and b.done_at >= p.company_since
        order by b.done_at desc limit 300) x), '[]'::jsonb)
  );
end $$;

revoke execute on function public.company_list() from public;
grant execute on function public.company_list() to anon, authenticated;
revoke execute on function public.set_my_company(uuid, text), public.company_answer(uuid, boolean), public.company_dash() from public, anon;
grant execute on function public.set_my_company(uuid, text), public.company_answer(uuid, boolean), public.company_dash() to authenticated;
revoke execute on function public.handle_new_user(), public.lock_profile_company() from public, anon, authenticated;

-- ============ 2) CONDO / SUBDIVISION: parking fee at PMO permit ============
-- site: bahay, condo, subdivision, commercial. pmo: wala, customer (siya ang kukuha), tech (+pmo_fee).
alter table public.bookings add column if not exists site text not null default 'bahay'
  check (site in ('bahay', 'condo', 'subdivision', 'commercial'));
alter table public.bookings add column if not exists pmo text not null default 'wala'
  check (pmo in ('wala', 'customer', 'tech'));
alter table public.bookings add column if not exists pmo_fee integer not null default 0;
insert into public.settings (key, value) values ('pmo_fee', '150'::jsonb) on conflict (key) do nothing;

-- Tumatakbo pagkatapos ng bookings_prep (alphabetical): idinadagdag ang PMO fee sa presyo ng serbisyo.
create or replace function public.site_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare w public.bookings;
begin
  if new.warranty_of is not null then
    select * into w from public.bookings where id = new.warranty_of;
    new.site := coalesce(w.site, 'bahay'); new.pmo := coalesce(w.pmo, 'wala'); new.pmo_fee := 0;   -- libre ang balik
    return new;
  end if;
  if new.site is null or new.site not in ('bahay', 'condo', 'subdivision', 'commercial') then new.site := 'bahay'; end if;
  if new.site = 'bahay' then new.pmo := 'wala';
  elsif new.pmo is null or new.pmo not in ('wala', 'customer', 'tech') then new.pmo := 'customer';
  end if;
  new.pmo_fee := case when new.pmo = 'tech' then greatest(0, round(public.cf_num('pmo_fee', 150)))::integer else 0 end;
  if new.pmo_fee > 0 then
    new.amt := new.amt + new.pmo_fee;
    new.svc := new.svc || ' + PMO permit (technician ang kukuha)';
  end if;
  return new;
end $$;
drop trigger if exists bookings_site_ins on public.bookings;
create trigger bookings_site_ins before insert on public.bookings
  for each row execute function public.site_booking_ins();

-- ============ 3) WARRANTY: cleaning 7 araw, repair 45 araw ============
insert into public.settings (key, value) values ('warranty_clean_days', '7'::jsonb), ('warranty_repair_days', '45'::jsonb)
  on conflict (key) do nothing;

-- Tumatakbo pagkatapos ng bookings_money (alphabetical). Bantay sa site/PMO, walang commission sa PMO fee,
-- at warranty ayon sa uri ng serbisyo (ang iba, gaya ng install, ay warranty_days pa rin).
create or replace function public.site_booking_upd() returns trigger
language plpgsql security definer set search_path = public as $$
declare d numeric;
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.site is distinct from old.site or new.pmo is distinct from old.pmo or new.pmo_fee is distinct from old.pmo_fee) then
    raise exception 'Bawal baguhin ang detalye ng booking';
  end if;
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' then
    new.commission := greatest(0, round((new.final_amt - coalesce(new.pmo_fee, 0)) * new.rate / 100.0));
    if new.warranty_of is null then
      if new.svc ~* 'repair' then d := public.cf_num('warranty_repair_days', 45); end if;
      if new.svc ~* 'cleaning' then d := greatest(coalesce(d, 0), public.cf_num('warranty_clean_days', 7)); end if;
      if d is not null then new.warranty_until := now() + make_interval(days => round(d)::integer); end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_site on public.bookings;
create trigger bookings_site before update on public.bookings
  for each row execute function public.site_booking_upd();
revoke execute on function public.site_booking_ins(), public.site_booking_upd() from public, anon, authenticated;

-- ============ 4) WINDOW TYPE: inverter at non-inverter ============
-- Hinahati ang "Window Type" sa Aircon cleaning. Parehong presyo muna; palitan sa admin tab na Serbisyo.
do $$
declare cat jsonb; c jsonb; g jsonb; ng jsonb; nc jsonb := '[]'::jsonb;
begin
  select value into cat from public.settings where key = 'catalog';
  if cat is null or jsonb_typeof(cat) <> 'array' then return; end if;
  if cat::text ilike '%Window Inverter%' then return; end if;
  for c in select * from jsonb_array_elements(cat) loop
    if c->>'k' = 'Aircon cleaning' then
      ng := '[]'::jsonb;
      for g in select * from jsonb_array_elements(c->'g') loop
        if g->>0 = 'Window Type' then
          ng := ng || jsonb_build_array(
            jsonb_build_array('Window Type · Non-Inverter', (select coalesce(jsonb_agg(jsonb_build_array(regexp_replace(s->>0, '^Window ', 'Window Non-Inverter '), s->1)), '[]'::jsonb) from jsonb_array_elements(g->1) s)),
            jsonb_build_array('Window Type · Inverter', (select coalesce(jsonb_agg(jsonb_build_array(regexp_replace(s->>0, '^Window ', 'Window Inverter '), s->1)), '[]'::jsonb) from jsonb_array_elements(g->1) s)));
        else
          ng := ng || jsonb_build_array(g);
        end if;
      end loop;
      c := jsonb_set(c, '{g}', ng);
    end if;
    nc := nc || jsonb_build_array(c);
  end loop;
  update public.settings set value = nc where key = 'catalog';
  -- Paulit-ulit na cleaning na naka-save sa lumang pangalan: gawing Non-Inverter para hindi pumalya.
  update public.repeat_plans set items = jsonb_set(items, '{cart}', (
      select jsonb_agg(case when x->>'c' = 'Aircon cleaning' and x->>'n' ~ '^Window [0-9]'
        then jsonb_set(x, '{n}', to_jsonb(regexp_replace(x->>'n', '^Window ', 'Window Non-Inverter '))) else x end)
      from jsonb_array_elements(items->'cart') x))
  where jsonb_typeof(items->'cart') = 'array' and items::text ~ '"Window [0-9]';
end $$;

-- Ayos (2026-11-30): kailangan ng admin ang SELECT/UPDATE sa companies (walang default grant sa project na ito).
grant select, update on public.companies to authenticated;
