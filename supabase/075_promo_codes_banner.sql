-- CoolFix 075: Promo code ng technician (revision #14) at promo banner ng admin (revision #15, 12.12).
-- Patakbuhin pagkatapos ng 067 (hindi nakadepende sa 070-074). Ligtas patakbuhin ulit.
--
--  #14 Promo code ng technician: gumagawa ang technician ng sariling code at siya ang pumipili kung magkano
--      ang discount (₱20 hanggang ₱1,000). Shareable ang link (coollfix.com/?promo=CODE).
--      - Magagamit lang ang code sa booking sa technician na gumawa nito.
--      - SAGOT NG TECHNICIAN ang discount: hindi ito ibinabalik ng CoolFix sa wallet niya.
--      - Hindi kinukunan ng commission ang discount: ang 20% ay sa halagang talagang sinisingil.
--      - Isang beses lang magagamit ng bawat customer ang bawat code (kapareho ng promo code ng admin).
--  #15 Promo banner: nasa settings.promo_banner (in-edit ng admin sa tab na Promo; ang litrato ay nasa public
--      bucket na avatars, sa folder ng admin). Lumalabas sa home ng customer at dashboard ng technician.
--      12.12 ngayong Disyembre: code CF1212, ₱100 off sa total bill, sagot ng CoolFix (gaya ng ibang promo code ng admin).

-- ===== Mga column =====
alter table public.promo_codes add column if not exists owner uuid references public.profiles(id) on delete cascade;
alter table public.promo_codes add column if not exists starts_at timestamptz;
create index if not exists promo_codes_owner on public.promo_codes (owner) where owner is not null;
-- true kapag code ng technician ang ginamit sa booking (siya ang sumasagot ng discount).
alter table public.bookings add column if not exists promo_tech boolean not null default false;

-- Nakikita ng technician ang sarili niyang mga code (admin: lahat, mula sa 017).
drop policy if exists "own promo" on public.promo_codes;
create policy "own promo" on public.promo_codes for select to authenticated using (owner = auth.uid());

-- ===== #14 Gumawa / i-on o i-off ang promo code ng technician =====
create or replace function public.tech_promo_save(p_code text, p_value integer, p_max integer default null, p_until timestamptz default null)
returns text language plpgsql security definer set search_path = public as $$
declare me public.profiles; c text := upper(btrim(coalesce(p_code, '')));
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role <> 'technician' then raise exception 'Para sa technician lang ito'; end if;
  if coalesce(me.acct_status, 'active') <> 'active' then raise exception 'Naka-pause o naka-ban ang account mo'; end if;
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
    values (c, 'fixed', p_value, p_max, false, p_until, true, left('Promo ni ' || me.name, 100), me.id);
  exception when unique_violation then
    raise exception 'May gumagamit na ng code na %. Pumili ng iba', c;
  end;
  return c;
end $$;

create or replace function public.tech_promo_toggle(p_code text, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_on and exists (select 1 from public.profiles where id = auth.uid() and coalesce(acct_status, 'active') <> 'active') then
    raise exception 'Naka-pause o naka-ban ang account mo';
  end if;
  if p_on and (select count(*) from public.promo_codes where owner = auth.uid() and active) >= 5 then
    raise exception 'Hanggang 5 aktibong promo code lang. Patayin muna ang isa';
  end if;
  update public.promo_codes set active = coalesce(p_on, false) where code = upper(btrim(p_code)) and owner = auth.uid();
  if not found then raise exception 'Walang ganitong promo code'; end if;
end $$;

-- Para sa link na ?promo=CODE: kanino ang code at magkano (walang ibang detalye).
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
  return jsonb_build_object('code', p.code, 'kind', p.kind, 'value', p.value, 'first_only', p.first_only,
    'starts_at', p.starts_at, 'expires_at', p.expires_at, 'tech_id', p.owner, 'tech_name', t.name);
end $$;

-- Preview sa booking form, kasama ang technician (code ng technician = sa kanya lang magagamit).
create or replace function public.check_promo(p_code text, p_amt integer, p_tech uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
declare p public.promo_codes;
begin
  select * into p from public.promo_codes where code = upper(btrim(coalesce(p_code, '')));
  if p.code is not null and p.starts_at is not null and p.starts_at > now() then
    raise exception 'Magagamit ang promo code na ito simula %', to_char(p.starts_at at time zone 'Asia/Manila', 'FMMon FMDD, YYYY');
  end if;
  if p.owner is not null and p.owner is distinct from p_tech then
    raise exception 'Magagamit lang ang code na ito kapag nag-book kay %', public.cf_first((select name from public.profiles where id = p.owner));
  end if;
  return public.check_promo(p_code, p_amt);
end $$;

revoke execute on function public.tech_promo_save(text, integer, integer, timestamptz), public.tech_promo_toggle(text, boolean),
  public.promo_info(text), public.check_promo(text, integer, uuid) from public, anon;
grant execute on function public.tech_promo_save(text, integer, integer, timestamptz), public.tech_promo_toggle(text, boolean),
  public.promo_info(text), public.check_promo(text, integer, uuid) to authenticated;

-- ===== Booking: tumatakbo pagkatapos ng prep_booking, region at quote (alphabetical ang ayos ng trigger) =====
-- Ang prep_booking (020) na ang sumusuri ng active, expiry, max uses at "isang beses bawat customer".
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
    if p.owner is distinct from new.tech_id then
      raise exception 'Magagamit lang ang code na ito kapag nag-book kay %', public.cf_first((select name from public.profiles where id = p.owner));
    end if;
    new.promo_tech := true;
  end if;
  return new;
end $$;
drop trigger if exists bookings_zzpromo on public.bookings;
create trigger bookings_zzpromo before insert on public.bookings for each row execute function public.promo_booking_ins();

-- Update: hindi mababago ng app ang promo_tech. Pagka-Natapos, hindi kinukunan ng commission ang discount ng technician.
-- Tumatakbo pagkatapos ng bookings_site at bookings_site_zparts (na nagkukuwenta ng commission).
create or replace function public.promo_booking_upd() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then new.promo_tech := old.promo_tech; end if;
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' and new.promo_tech
     and coalesce(new.discount, 0) > 0 and new.commission is not null then
    new.commission := greatest(0, new.commission - round(new.discount * new.rate / 100.0))::integer;
  end if;
  return new;
end $$;
drop trigger if exists bookings_site_zzpromo on public.bookings;
create trigger bookings_site_zzpromo before update on public.bookings for each row execute function public.promo_booking_upd();

-- Kapareho ng 025 after_booking, maliban sa isang bagay: kapag code ng technician ang ginamit (promo_tech),
-- HINDI ibinabalik ng CoolFix ang discount sa wallet niya (siya ang nagbigay nito).
create or replace function public.after_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text := './#b=' || new.id; ref public.referrals; amt integer; nm text := public.cf_first(new.cust_name); tn text := public.cf_first(new.tech_name);
begin
  if tg_op = 'INSERT' then
    perform public.cf_push(new.tech_id,
      case when new.warranty_of is not null then 'Warranty: babalikan ka ni ' || nm
           when new.plan_id is not null then 'Paulit-ulit na cleaning ni ' || nm
           else 'Bagong booking mula kay ' || nm end,
      new.svc || ' · ' || public.cf_when(new.sched_at), u, 'b' || new.id);
    return null;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'Tinanggap' then perform public.cf_push(new.customer_id, 'Tinanggap ni ' || tn || ' ang booking mo', public.cf_when(new.sched_at) || ' · ' || new.svc, u, 'b' || new.id);
    elsif new.status = 'Papunta na' then perform public.cf_push(new.customer_id, 'Papunta na si ' || tn || '!', 'Buksan ang app para makita kung nasaan na siya.', u, 'b' || new.id);
    elsif new.status = 'Dumating na' then perform public.cf_push(new.customer_id, 'Dumating na si ' || tn, new.svc, u, 'b' || new.id);
    elsif new.status = 'Natapos' then perform public.cf_push(new.customer_id, 'Tapos na ang trabaho ni ' || tn, 'Babayaran: ₱' || to_char(new.final_amt + new.booking_fee - new.discount, 'FM999,999,990') || '. I-rate ang serbisyo sa app.', u, 'b' || new.id);
    elsif new.status = 'Tinanggihan' then perform public.cf_push(new.customer_id, 'Hindi available si ' || tn, 'Pumili ng ibang technician sa app.', u, 'b' || new.id);
    elsif new.status = 'Kinansela' then perform public.cf_push(new.tech_id, 'Kinansela ni ' || nm || ' ang booking', new.svc, u, 'b' || new.id);
    end if;
    if new.status in ('Kinansela', 'Tinanggihan') then
      update public.credits set booking_id = null where booking_id = new.id;
    end if;
    if new.status = 'Natapos' then
      if new.discount > 0 and not coalesce(new.promo_tech, false)
         and not exists (select 1 from public.wallet_tx where booking_id = new.id and kind = 'promo') then
        perform public.wallet_add(new.tech_id, 'promo', new.discount,
          'Discount na sagot ng CoolFix (' || case when new.promo = 'CREDIT' then 'credit' else new.promo end || ') · ' || new.code, new.id, null);
      end if;
      select * into ref from public.referrals where new_user = new.customer_id and rewarded_at is null for update;
      if ref.new_user is not null and new.warranty_of is null then
        update public.referrals set rewarded_at = now() where new_user = ref.new_user;
        amt := round(public.cf_num('ref_inv', 50))::integer;
        if amt > 0 then
          insert into public.credits (user_id, amt, note) values (ref.referrer, amt, 'Referral: natapos ang unang booking ni ' || nm);
          perform public.cf_push(ref.referrer, 'May ₱' || amt || ' credit ka!', 'Natapos na ang unang booking ni ' || nm || '. Awtomatikong ibabawas ito sa susunod mong booking.', './#me', 'ref');
        end if;
      end if;
    end if;
  end if;
  if new.q_status is distinct from old.q_status then
    if new.q_status = 'hinihintay' then perform public.cf_push(new.customer_id, 'May quote si ' || tn || ': ' || case when new.q_amt < 0 then '-₱' || abs(new.q_amt) else '+₱' || new.q_amt end, new.q_note || ' · Buksan para aprubahan o tanggihan', u, 'q' || new.id);
    elsif new.q_status = 'aprubado' then perform public.cf_push(new.tech_id, 'Inaprubahan ni ' || nm || ' ang quote mo', new.q_note, u, 'q' || new.id);
    elsif new.q_status = 'tinanggihan' then perform public.cf_push(new.tech_id, 'Hindi inaprubahan ni ' || nm || ' ang quote', new.q_note, u, 'q' || new.id);
    end if;
  end if;
  return null;
end $$;

-- Hindi dapat matawag bilang /rpc ang mga trigger function (kapareho ng 066).
revoke execute on function public.promo_booking_ins(), public.promo_booking_upd(), public.after_booking() from public, anon, authenticated;

-- ===== #15 Promo banner at 12.12 =====
-- 12.12: ₱100 off sa total bill, isang beses bawat customer, hanggang Dec 12, 2026 11:59 PM. Sagot ng CoolFix.
insert into public.promo_codes (code, kind, value, max_uses, first_only, starts_at, expires_at, active, note)
values ('CF1212', 'fixed', 100, null, false, null, '2026-12-12 23:59:59+08', true, '12.12 Promo (banner)')
on conflict (code) do nothing;

insert into public.settings (key, value) values ('promo_banner', jsonb_build_object(
  'on', true,
  'title', '12.12 PROMO',
  'text', '₱100 OFF sa total bill mo! Gamitin ang code CF1212 sa booking. Hanggang Dec 12 lang.',
  'tnote', 'Sagot ng CoolFix ang ₱100 discount ng CF1212. Ibabalik ito sa wallet mo pagkatapos ng trabaho, kaya buo pa rin ang kita mo.',
  'img', 'img/promo-1212.jpg',
  'code', 'CF1212',
  'who', 'all',
  'until', '2026-12-12T23:59:59+08:00'))
on conflict (key) do nothing;
