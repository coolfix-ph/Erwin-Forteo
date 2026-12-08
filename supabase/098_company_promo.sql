-- CoolFix 098: promo code ng company. Pareho ng promo code ng technician (075): ₱20–₱1,000 off, hanggang 5 aktibo,
-- isang beses bawat customer. Magagamit lang kapag nag-book sa kumpirmadong technician ng company (aprubado).
-- Sagot ng company/technician ang discount (promo_tech = true): hindi ito ibinabalik ng CoolFix sa wallet.
-- Kailangan muna ang 075 at 097.

-- Company ng technician (kumpirmado at aprubado), o null.
create or replace function public.cf_tech_co(t uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.profiles p join public.companies c on c.id = p.company_id
  where p.id = t and p.role = 'technician' and p.company_ok and c.status = 'aprubado'
$$;

-- Magagamit ba ng booking kay p_tech ang code na pag-aari ni owner? (technician mismo o ang company niya)
create or replace function public.cf_promo_ok(owner uuid, p_tech uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(owner is null or owner = p_tech or owner = public.cf_tech_co(p_tech), false)   -- null = hindi puwede
$$;
create or replace function public.cf_promo_who(owner uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.role = 'company' then 'sa technician ng ' || coalesce((select name from public.companies where id = owner), p.name)
              else 'kay ' || public.cf_first(p.name) end
  from public.profiles p where p.id = owner
$$;

create or replace function public.tech_promo_save(p_code text, p_value integer, p_max integer default null, p_until timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare me public.profiles; c text := upper(btrim(coalesce(p_code, '')));
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role not in ('technician', 'company') then raise exception 'Para sa technician o company lang ito'; end if;
  if coalesce(me.acct_status, 'active') <> 'active' then raise exception 'Naka-pause o naka-ban ang account mo'; end if;
  if me.role = 'company' and not exists (select 1 from public.companies where id = me.id and status = 'aprubado') then
    raise exception 'Kailangang aprubado muna ng CoolFix ang company mo';
  end if;
  if c !~ '^[A-Z0-9]{4,15}$' then raise exception 'Code: 4 hanggang 15 letra o numero, walang espasyo'; end if;
  if c in ('CREDIT') then raise exception 'Pumili ng ibang code'; end if;
  if p_value is null or p_value < 20 or p_value > 1000 then raise exception 'Discount: ₱20 hanggang ₱1,000 lang'; end if;
  if p_max is not null and (p_max < 1 or p_max > 1000) then raise exception 'Ilang beses magagamit: 1 hanggang 1000'; end if;
  if p_until is not null and (p_until < now() or p_until > now() + interval '366 days') then
    raise exception 'Expiry: mula bukas hanggang 1 taon';
  end if;
  if (select count(*) from public.promo_codes where owner = me.id and active) >= 5 then
    raise exception 'Hanggang 5 aktibong promo code lang. Patayin muna ang isa';
  end if;
  begin
    insert into public.promo_codes (code, kind, value, max_uses, first_only, expires_at, active, note, owner)
    values (c, 'fixed', p_value, p_max, false, p_until, true,
            left(case when me.role = 'company' then 'Promo ng ' || coalesce((select name from public.companies where id = me.id), me.name) else 'Promo ni ' || me.name end, 100), me.id);
  exception when unique_violation then
    raise exception 'May gumagamit na ng code na %. Pumili ng iba', c;
  end;
  return c;
end $$;

create or replace function public.promo_info(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.promo_codes; t public.profiles;
begin
  if auth.uid() is null then raise exception 'Mag-log in muna'; end if;
  select * into p from public.promo_codes where code = upper(btrim(coalesce(p_code, '')));
  if p.code is null or not p.active or (p.expires_at is not null and p.expires_at < now()) then
    raise exception 'Hindi valid o expired na ang promo code';
  end if;
  if p.owner is not null then select * into t from public.profiles where id = p.owner; end if;
  if t.role = 'company' then
    return jsonb_build_object('code', p.code, 'kind', p.kind, 'value', p.value, 'first_only', p.first_only,
      'starts_at', p.starts_at, 'expires_at', p.expires_at, 'tech_id', null, 'tech_name', null,
      'co_id', t.id, 'co_name', (select name from public.companies where id = t.id));
  end if;
  return jsonb_build_object('code', p.code, 'kind', p.kind, 'value', p.value, 'first_only', p.first_only,
    'starts_at', p.starts_at, 'expires_at', p.expires_at, 'tech_id', p.owner, 'tech_name', t.name);
end $$;

create or replace function public.check_promo(p_code text, p_amt integer, p_tech uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare p public.promo_codes;
begin
  select * into p from public.promo_codes where code = upper(btrim(coalesce(p_code, '')));
  if p.code is not null and p.starts_at is not null and p.starts_at > now() then
    raise exception 'Magagamit ang promo code na ito simula %', to_char(p.starts_at at time zone 'Asia/Manila', 'FMMon FMDD, YYYY');
  end if;
  if p.code is not null and not public.cf_promo_ok(p.owner, p_tech) then
    raise exception 'Magagamit lang ang code na ito kapag nag-book %', public.cf_promo_who(p.owner);
  end if;
  return public.check_promo(p_code, p_amt);
end $$;

create or replace function public.promo_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.promo_codes;
begin
  new.promo_tech := false;
  if new.warranty_of is not null or coalesce(new.promo, '') in ('', 'CREDIT') then return new; end if;
  select * into p from public.promo_codes where code = new.promo;
  if p.code is null then return new; end if;
  if p.starts_at is not null and p.starts_at > now() then
    raise exception 'Magagamit ang promo code na ito simula %', to_char(p.starts_at at time zone 'Asia/Manila', 'FMMon FMDD, YYYY');
  end if;
  if p.owner is not null then
    if not public.cf_promo_ok(p.owner, new.tech_id) then
      raise exception 'Magagamit lang ang code na ito kapag nag-book %', public.cf_promo_who(p.owner);
    end if;
    new.promo_tech := true;
  end if;
  return new;
end $$;

revoke execute on function public.cf_tech_co(uuid), public.cf_promo_ok(uuid, uuid), public.cf_promo_who(uuid) from public, anon, authenticated;
