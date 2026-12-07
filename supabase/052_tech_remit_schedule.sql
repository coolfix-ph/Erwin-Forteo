-- 052: Daily remittance, oras ng pag-online at radius (revision #6, #10, #14).
-- Patakbuhin pagkatapos ng 051. Ligtas patakbuhin ulit.
--
--  #6 Daily remittance: naka-off ang ₱500 minimum, kaya manual ang load. Ibinabawas pa rin sa wallet ang
--     commission (20% ng labor, hindi kasama ang parts) pagka-Natapos ng bawat job. Kapag negative ang
--     wallet sa pagsisimula ng araw (Asia/Manila) at hindi pa nababayaran (top-up na inaprubahan o
--     dagdag na load mula sa admin), hindi makakapag-online at hindi makakatanggap ng booking ang technician.
--     Setting: remit_daily (true = naka-on). Hindi saklaw ang warranty / libreng balik.
--  #10 Iskedyul ng pag-online: profiles.avail = {"on":true,"days":[1,2,3,4,5,6],"from":"08:00","to":"18:00"}.
--     Sa labas ng oras na iyon, hindi makakapag-online, awtomatikong ino-offline, at hindi ma-book.
--  #14 Radius: profiles.radius_km. Technician: hanggang saan lang siya pwedeng i-book. Customer: hanggang
--     saan ang technician na ipapakita sa kanya.

alter table public.profiles add column if not exists avail jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists radius_km smallint;
alter table public.profiles drop constraint if exists profiles_avail_ok;
alter table public.profiles add constraint profiles_avail_ok check (jsonb_typeof(avail) = 'object' and length(avail::text) < 300);
alter table public.profiles drop constraint if exists profiles_radius_ok;
alter table public.profiles add constraint profiles_radius_ok check (radius_km is null or radius_km between 1 and 300);
grant select (avail, radius_km) on public.profiles to authenticated;
grant update (avail, radius_km) on public.profiles to authenticated;

insert into public.settings (key, value) values ('remit_daily', 'true'::jsonb) on conflict (key) do nothing;

-- Simula ng araw ngayon sa Pilipinas
create or replace function public.cf_today() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila'
$$;

-- Halagang dapat i-remit bago makatanggap ulit ng booking (0 = ok).
create or replace function public.remit_owed(t uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when not public.cf_bool('remit_daily', true) then 0 else greatest(0, -(
    coalesce((select balance_after from public.wallet_tx where tech_id = t and created_at < public.cf_today()
              order by created_at desc, id desc limit 1), 0)
    + coalesce((select sum(amt) from public.wallet_tx where tech_id = t and created_at >= public.cf_today() and amt > 0), 0)
  ))::integer end
$$;

-- Buod para sa technician: utang mula sa mga nakaraang araw, commission ngayong araw, at balance.
create or replace function public.my_remit() returns table(owed integer, today_due integer, today_jobs integer, balance integer, on_ boolean)
language sql stable security definer set search_path = public as $$
  select public.remit_owed(auth.uid()),
    coalesce((select -sum(amt) from public.wallet_tx where tech_id = auth.uid() and created_at >= public.cf_today() and kind in ('commission', 'booking_fee', 'adjust') and amt < 0), 0)::integer,
    (select count(*) from public.bookings where tech_id = auth.uid() and status = 'Natapos' and done_at >= public.cf_today())::integer,
    coalesce((select w.balance from public.wallets w where w.tech_id = auth.uid()), 0),
    public.cf_bool('remit_daily', true)
$$;
grant execute on function public.my_remit() to authenticated;

-- Para sa admin: lahat ng technician na may babayaran.
create or replace function public.admin_remit_list() returns table(tech_id uuid, name text, phone text, owed integer, today_due integer, balance integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.phone, public.remit_owed(p.id),
    coalesce((select -sum(amt) from public.wallet_tx x where x.tech_id = p.id and x.created_at >= public.cf_today() and x.kind in ('commission', 'booking_fee', 'adjust') and x.amt < 0), 0)::integer,
    coalesce((select w.balance from public.wallets w where w.tech_id = p.id), 0)
  from public.profiles p
  where public.is_admin() and p.role = 'technician'
  order by 4 desc, 5 desc
$$;
grant execute on function public.admin_remit_list() to authenticated;

-- Pasok ba ang oras sa iskedyul ng technician?
create or replace function public.avail_ok(av jsonb, at timestamptz) returns boolean
language plpgsql stable as $$
declare l timestamp := at at time zone 'Asia/Manila'; f time; e time; t time := l::time;
begin
  if av is null or not coalesce((av->>'on')::boolean, false) then return true; end if;
  if jsonb_typeof(av->'days') = 'array' and not ((av->'days') @> to_jsonb(extract(dow from l)::int)) then return false; end if;
  begin f := coalesce((av->>'from')::time, '00:00'); e := coalesce((av->>'to')::time, '23:59'); exception when others then return true; end;
  if f = e then return true; end if;
  return case when f < e then t >= f and t < e else t >= f or t < e end;
exception when others then return true;
end $$;

-- Bantay sa pag-online: may utang na remittance o labas sa iskedyul.
create or replace function public.guard_tech_online() returns trigger
language plpgsql security definer set search_path = public as $$
declare o integer;
begin
  if new.role = 'technician' and new.avail is distinct from old.avail then
    if jsonb_typeof(new.avail->'days') is distinct from 'array' and coalesce((new.avail->>'on')::boolean, false) then
      raise exception 'Pumili ng kahit isang araw';
    end if;
  end if;
  if auth.uid() is not null and not public.is_admin() and new.role = 'technician' and new.online and not old.online then
    o := public.remit_owed(new.id);
    if o > 0 then
      raise exception 'May hindi pa nare-remit na commission na ₱% mula sa mga nakaraang araw. Mag-remit muna sa CoolFix (Wallet → Mag-top up) para makapag-online', o;
    end if;
    if not public.avail_ok(new.avail, now()) then
      raise exception 'Wala ka sa oras ng iskedyul mo. Palitan ang iskedyul kung gusto mong mag-online ngayon';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_zy_online on public.profiles;
create trigger profiles_zy_online before update on public.profiles
  for each row execute function public.guard_tech_online();

-- Bantay sa bagong booking: utang, iskedyul at radius ng technician.
create or replace function public.booking_tech_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.profiles; km double precision;
begin
  if new.warranty_of is not null then return new; end if;
  select * into t from public.profiles where id = new.tech_id;
  if t.id is null then return new; end if;
  if public.remit_owed(t.id) > 0 then
    raise exception 'Hindi available ngayon ang technician na ito. Pumili ng iba';
  end if;
  if not public.avail_ok(t.avail, coalesce(new.sched_at, now())) then
    raise exception 'Wala sa oras ng trabaho ng technician na ito ang napili mo. Pumili ng ibang oras o ibang technician';
  end if;
  if t.radius_km is not null and t.lat is not null and new.cust_lat is not null and new.cust_lng is not null then
    km := 6371 * 2 * asin(sqrt(power(sin(radians(new.cust_lat - t.lat) / 2), 2)
          + cos(radians(t.lat)) * cos(radians(new.cust_lat)) * power(sin(radians(new.cust_lng - t.lng) / 2), 2)));
    if km > t.radius_km then
      raise exception 'Malayo ka sa sakop ng technician na ito (hanggang % km lang). Pumili ng mas malapit', t.radius_km;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_tech_rules on public.bookings;
create trigger bookings_tech_rules before insert on public.bookings
  for each row execute function public.booking_tech_rules();

-- Bantay sa pagtanggap ng booking (Bago → Tinanggap / Papunta na): may utang na remittance.
create or replace function public.booking_accept_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare o integer;
begin
  if auth.uid() is not null and auth.uid() = old.tech_id and old.status = 'Bago' and new.status in ('Tinanggap', 'Papunta na')
     and old.warranty_of is null then
    o := public.remit_owed(old.tech_id);
    if o > 0 then
      raise exception 'May hindi pa nare-remit na commission na ₱%. Mag-remit muna sa CoolFix para makatanggap ng booking', o;
    end if;
    if exists (select 1 from public.profiles where id = old.tech_id and acct_status <> 'active') then
      raise exception 'Naka-pause o naka-ban ang account mo';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_accept_rules on public.bookings;
create trigger bookings_accept_rules before update on public.bookings
  for each row execute function public.booking_accept_rules();

-- Kada 5 minuto: i-offline ang technician na labas na sa iskedyul o may utang, at paalalahanan siya.
create or replace function public.tech_auto_offline() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select id, avail, public.remit_owed(id) o from public.profiles where role = 'technician' and online loop
    if r.o > 0 then
      update public.profiles set online = false where id = r.id;
      perform public.cf_push(r.id, 'Mag-remit muna sa CoolFix', 'May ₱' || r.o || ' na commission mula kahapon na hindi pa nare-remit. Hindi ka muna makakatanggap ng booking.', './#wl', 'remit', 'remit-' || r.id || '-' || to_char(now() at time zone 'Asia/Manila', 'YYYYMMDD'));
    elsif not public.avail_ok(r.avail, now()) then
      update public.profiles set online = false where id = r.id;
      perform public.cf_push(r.id, 'Offline ka na', 'Tapos na ang oras sa iskedyul mo. Mag-online ulit sa susunod mong oras.', './', 'avail', 'avail-' || r.id || '-' || to_char(now() at time zone 'Asia/Manila', 'YYYYMMDDHH24'));
    end if;
  end loop;
  -- Paalala bago matapos ang araw (8 PM): i-remit ang commission ngayong araw.
  if extract(hour from now() at time zone 'Asia/Manila') = 20 then
    for r in select x.tech_id, -sum(x.amt) d, max(w.balance) bal from public.wallet_tx x join public.wallets w using (tech_id)
              where x.created_at >= public.cf_today() and x.kind in ('commission', 'booking_fee') group by x.tech_id loop
      if r.bal < 0 and public.cf_bool('remit_daily', true) then
        perform public.cf_push(r.tech_id, 'I-remit ang commission ngayong araw', 'Kailangan mong i-remit ang ₱' || (-r.bal) || ' sa CoolFix bago matapos ang araw para makatanggap ng booking bukas.', './#wl', 'remit', 'remitpm-' || r.tech_id || '-' || to_char(now() at time zone 'Asia/Manila', 'YYYYMMDD'));
      end if;
    end loop;
  end if;
end $$;
revoke execute on function public.tech_auto_offline() from public, anon, authenticated;
select cron.unschedule('coolfix-tech-offline') where exists (select 1 from cron.job where jobname = 'coolfix-tech-offline');
select cron.schedule('coolfix-tech-offline', '*/5 * * * *', 'select public.tech_auto_offline()');

-- #25 Lokasyon ng customer para sa "Locate": GPS sa booking, o ang huling GPS/pin ng customer.
-- Para lang sa customer na may booking o chat sa technician na ito.
create or replace function public.tech_cust_pos(cid uuid) returns table(lat double precision, lng double precision, src text, at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.bookings where tech_id = auth.uid() and customer_id = cid)
     and not exists (select 1 from public.conversations where tech_id = auth.uid() and customer_id = cid) then
    return;
  end if;
  return query
    select x.la, x.ln, x.s, x.t from (
      (select b.cust_lat la, b.cust_lng ln, 'booking'::text s, b.created_at t, 0 o from public.bookings b
        where b.tech_id = auth.uid() and b.customer_id = cid and b.cust_lat is not null order by b.created_at desc limit 1)
      union all
      (select p.lat, p.lng, coalesce(nullif(p.src, ''), 'gps'), p.seen_at, 1 from public.cust_pings p where p.user_id = cid limit 1)
    ) x order by x.o limit 1;
end $$;
grant execute on function public.tech_cust_pos(uuid) to authenticated;
