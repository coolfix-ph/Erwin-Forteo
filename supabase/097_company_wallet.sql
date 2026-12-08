-- CoolFix 097: wallet ng company. Sa kumpirmadong technician ng aprubadong company, ang wallet ng COMPANY ang
-- binabawasan ng commission, booking fee at iba pang singil ng CoolFix (hindi ang wallet ng technician).
-- Pareho ang patakaran ng top-up (minimum, screenshot, admin ang nag-aapruba) at ng minimum na balance:
-- kapag kulang ang wallet ng company, hindi makakapag-online at makakatanggap ng job ang mga technician nila.
-- Ligtas patakbuhin ulit. Kailangan muna ang 093.

-- Kanino ang wallet na sisingilin para sa technician na ito.
create or replace function public.cf_payer(t uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce((select c.id from public.profiles p join public.companies c on c.id = p.company_id
                   where p.id = t and p.role = 'technician' and p.company_ok and c.status = 'aprubado'), t)
$$;

-- Galaw na galing sa booking (commission, booking fee, tax, refund ng discount, cancellation fee): papunta sa
-- wallet ng company kung kumpirmadong technician nila. Top-up at adjust/reset ng admin (walang booking): sa mismong wallet.
create or replace function public.wallet_add(t uuid, k text, a integer, n text, b bigint, tp bigint)
returns integer language plpgsql security definer set search_path = public as $$
declare bal integer; w uuid := case when b is null or k = 'topup' then t else public.cf_payer(t) end;
begin
  if w <> t then n := coalesce(n, '') || ' · ' || coalesce((select name from public.profiles where id = t), ''); end if;
  insert into public.wallets (tech_id) values (w) on conflict (tech_id) do nothing;
  update public.wallets set balance = balance + a, updated_at = now() where tech_id = w returning balance into bal;
  insert into public.wallet_tx (tech_id, kind, amt, balance_after, booking_id, topup_id, note, by_id)
  values (w, k, a, bal, b, tp, coalesce(n, ''), auth.uid());
  -- Kapag bumaba sa minimum, i-offline (pati lahat ng technician ng company) para hindi na makatanggap ng bagong job.
  if public.wallet_low(w) then
    update public.profiles set online = false
     where online and (id = w or (company_id = w and company_ok and role = 'technician'));
  end if;
  return bal;
end $$;

create or replace function public.wallet_low(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.cf_bool('wallet_required', false)
     and coalesce((select balance from public.wallets where tech_id = public.cf_payer(t)), 0) < public.cf_num('wallet_min', 200)
$$;

create or replace function public.remit_owed(t uuid) returns integer
language sql stable security definer set search_path = public as $$
  with w as (select public.cf_payer(t) id)
  select case when not public.cf_bool('remit_daily', true) then 0 else greatest(0, -(
    coalesce((select balance_after from public.wallet_tx, w where tech_id = w.id and created_at < public.cf_today()
              order by created_at desc, public.wallet_tx.id desc limit 1), 0)
    + coalesce((select sum(amt) from public.wallet_tx, w where tech_id = w.id and created_at >= public.cf_today() and amt > 0), 0)
  ))::integer end
$$;

-- Top-up: technician o company. Ang technician na company ang nagbabayad ay hindi na nagto-top up.
create or replace function public.prep_topup() returns trigger
language plpgsql security definer set search_path = public as $$
declare mn integer := round(public.cf_num('topup_min', 500));
begin
  if new.amt is null or new.amt < mn then
    raise exception 'Ang pinakamababang top-up ay ₱%', mn;
  end if;
  if new.method in ('paymongo', 'xendit') then
    if auth.uid() is not null then raise exception 'Hindi pwede'; end if;
    new.status := 'naghihintay'; new.proof := ''; new.note := ''; new.pm_payment := ''; new.paid_with := '';
    new.reviewed_at := null; new.reviewed_by := null; new.created_at := now();
    return new;
  end if;
  if auth.uid() is not null and not public.is_admin() then
    if not exists (select 1 from public.profiles where id = auth.uid() and role in ('technician', 'company')) then
      raise exception 'Technician o company lang ang pwedeng mag-top up';
    end if;
    if public.cf_payer(auth.uid()) <> auth.uid() then
      raise exception 'Ang company mo ang nagto-top up ng wallet para sa commission. Sabihan sila kung kulang na';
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

-- Admin: puwede ring i-adjust ang wallet ng company.
create or replace function public.wallet_adjust(t uuid, a integer, why text) returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng mag-adjust ng wallet'; end if;
  if a = 0 or abs(a) > 100000 then raise exception 'Maglagay ng tamang halaga'; end if;
  if coalesce(trim(why), '') = '' then raise exception 'Ilagay ang dahilan'; end if;
  if not exists (select 1 from public.profiles where id = t and role in ('technician', 'company')) then raise exception 'Hindi technician o company ito'; end if;
  return public.wallet_add(t, case when a > 0 then 'bonus' else 'adjust' end, a, trim(why), null, null);
end $$;

-- Mas malinaw na mensahe sa technician kapag ang company ang kulang.
create or replace function public.wallet_online() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and new.role = 'technician'
     and new.online and not old.online and public.wallet_low(new.id) then
    if public.cf_payer(new.id) <> new.id then
      raise exception 'Kulang ang wallet ng company mo (minimum ₱%). Sabihan ang company mo na mag-top up', round(public.cf_num('wallet_min', 200));
    end if;
    raise exception 'Kulang ang wallet balance mo (minimum ₱%). Mag-top up muna', round(public.cf_num('wallet_min', 200));
  end if;
  return new;
end $$;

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
    if o > 0 and public.cf_payer(new.id) <> new.id then
      raise exception 'May hindi pa nare-remit na commission na ₱% ang company mo. Sabihan sila na mag-remit sa CoolFix para makapag-online ka', o;
    elsif o > 0 then
      raise exception 'May hindi pa nare-remit na commission na ₱% mula sa mga nakaraang araw. Mag-remit muna sa CoolFix (Wallet → Mag-top up) para makapag-online', o;
    end if;
    if not public.avail_ok(new.avail, now()) then
      raise exception 'Wala ka sa oras ng iskedyul mo. Palitan ang iskedyul kung gusto mong mag-online ngayon';
    end if;
  end if;
  return new;
end $$;

-- Admin: kasama ang mga company sa listahan ng remittance.
create or replace function public.admin_remit_list()
returns table(tech_id uuid, name text, phone text, owed integer, today_due integer, balance integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.phone, public.remit_owed(p.id),
    coalesce((select -sum(amt) from public.wallet_tx x where x.tech_id = p.id and x.created_at >= public.cf_today() and x.kind in ('commission', 'booking_fee', 'adjust') and x.amt < 0), 0)::integer,
    coalesce((select w.balance from public.wallets w where w.tech_id = p.id), 0)
  from public.profiles p
  where public.is_admin() and p.role in ('technician', 'company')
  order by 4 desc, 5 desc
$$;

-- Technician: kung company ang nagbabayad, pangalan ng company (para sa Wallet page).
create or replace function public.wallet_payer() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when w <> auth.uid() then jsonb_build_object('id', w, 'name', (select name from public.companies where id = w)) end
  from (select public.cf_payer(auth.uid()) w) x
$$;

revoke execute on function public.cf_payer(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_payer() from public, anon;
grant execute on function public.wallet_payer() to authenticated;
