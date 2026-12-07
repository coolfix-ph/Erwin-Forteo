-- CoolFix 070: Admin revisions (#1, #2, #12)
--  1. Reset ng transaction totals: setting na tx_reset_at (oras sa ms). Walang binubura na booking.
--  2. Pinakamababang top-up: ₱200 (dating ₱500). Hindi ginagalaw ang topup_on (naka-OFF pa rin).
--  3. (Walang SQL) Technician list ayon sa Luzon/Visayas/Mindanao at city: sa app lang.
--  12. Ban / delete ng customer account mula sa admin.
-- Patakbuhin nang buo sa Supabase SQL Editor. Ligtas itong patakbuhin ulit.

-- ===== 1. Reset =====
insert into public.settings (key, value) values ('tx_reset_at', '0'::jsonb)
on conflict (key) do nothing;

-- ===== 2. Top-up minimum ₱200 =====
insert into public.settings (key, value) values ('topup_min', '200'::jsonb)
on conflict (key) do update set value = excluded.value;

-- ===== 12. Ban ng customer =====
-- Naka-ban: hindi makakapag-log in (auth banned_until), hindi makakapag-book, at hindi makakagawa ng
-- bagong account gamit ang parehong email o cellphone (blocked_identities mula sa 050).
-- Ang after_tech_acct (050) ang nagtatabi ng email/cellphone sa blocked_identities at nagpapadala ng notification.
create or replace function public.admin_set_cust_acct(t uuid, st text, note text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng gumawa nito'; end if;
  if st not in ('active', 'banned') then raise exception 'Mali ang status'; end if;
  if not exists (select 1 from public.profiles where id = t and role = 'customer') then
    raise exception 'Wala nang ganitong customer account';
  end if;
  update public.profiles set acct_status = st,
         acct_note = case when st = 'active' then '' else left(coalesce(trim(note), ''), 300) end
   where id = t;
  if st = 'banned' then
    -- Email at cellphone lang ang hinaharangan sa customer (hindi ang pangalan, baka may kapangalan lang).
    delete from public.blocked_identities where profile_id = t and kind not in ('email', 'phone');
    update auth.users set banned_until = 'infinity' where id = t;
    delete from auth.sessions where user_id = t;
  else
    delete from public.blocked_identities where profile_id = t;
    update auth.users set banned_until = null where id = t;
  end if;
end $$;
revoke execute on function public.admin_set_cust_acct(uuid, text, text) from public, anon;
grant execute on function public.admin_set_cust_acct(uuid, text, text) to authenticated;

-- Hindi makakapag-book ang naka-ban na customer (kahit bukas pa ang app niya).
create or replace function public.booking_cust_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = new.customer_id and role = 'customer' and acct_status = 'banned') then
    raise exception 'Naka-ban ang account mo, kaya hindi ka makakapag-book. Makipag-ugnayan sa CoolFix';
  end if;
  return new;
end $$;
drop trigger if exists bookings_cust_active on public.bookings;
create trigger bookings_cust_active before insert on public.bookings
  for each row execute function public.booking_cust_active();
revoke execute on function public.booking_cust_active() from public, anon, authenticated;

-- Check bago mag-sign up ang customer: '' ok, 'banned' kapag tugma ang email o cellphone sa naka-ban.
create or replace function public.cust_signup_check(p_email text, p_phone text) returns text
language sql stable security definer set search_path = public as $$
  select case when exists (
    select 1 from public.blocked_identities b
     where b.status = 'banned' and (
           (b.kind = 'email' and b.val = lower(btrim(coalesce(p_email, ''))) and b.val <> '')
        or (b.kind = 'phone' and length(public.cf_nphone(p_phone)) = 10 and b.val = public.cf_nphone(p_phone)))
  ) then 'banned' else '' end
$$;
revoke execute on function public.cust_signup_check(text, text) from public;
grant execute on function public.cust_signup_check(text, text) to anon, authenticated;

-- Harang din sa database (kung lalampasan ang app).
create or replace function public.cf_cust_ban_signup() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m->>'role' = 'customer' and public.cust_signup_check(new.email, m->>'phone') = 'banned' then
    raise exception 'Naka-ban ang account na gamit ang email o cellphone na ito';
  end if;
  return new;
end $$;
drop trigger if exists cf_cust_ban_signup on auth.users;
create trigger cf_cust_ban_signup before insert on auth.users
  for each row execute function public.cf_cust_ban_signup();
revoke execute on function public.cf_cust_ban_signup() from public, anon, authenticated;

-- ===== 12. Delete ng customer =====
-- Kapareho ng delete_my_account (055): walang booking, buburahin nang buo. May booking, buburahin ang
-- personal na impormasyon at login pero maiiwan ang record ng booking at bayad.
create or replace function public.admin_delete_customer(t uuid) returns text
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng magbura ng account'; end if;
  select * into p from public.profiles where id = t;
  if p.id is null then raise exception 'Wala nang ganitong account'; end if;
  if p.role <> 'customer' then raise exception 'Customer lang ang pwedeng burahin dito'; end if;
  if exists (select 1 from public.bookings where customer_id = t and status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na')) then
    raise exception 'May aktibong booking pa ang customer na ito. Hintaying matapos o ma-cancel muna';
  end if;
  if not exists (select 1 from public.bookings where customer_id = t) then
    delete from auth.users where id = t;
    return 'deleted';
  end if;
  delete from public.push_subs where user_id = t;
  delete from public.saved_techs where customer_id = t;
  delete from public.cust_pings where user_id = t;
  update public.repeat_plans set active = false where customer_id = t;
  update public.profiles set name = 'Binurang account', phone = '', addr = '', lat = null, lng = null,
         socials = '{}'::jsonb, docs = '{}'::jsonb, avatar = null, bio = ''
   where id = t;
  update auth.users set email = 'deleted-' || t || '@deleted.coolfix', phone = null,
         raw_user_meta_data = '{}'::jsonb, encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         banned_until = 'infinity'
   where id = t;
  delete from auth.sessions where user_id = t;
  return 'anonymized';
end $$;
revoke execute on function public.admin_delete_customer(uuid) from public, anon;
grant execute on function public.admin_delete_customer(uuid) to authenticated;

-- Check (dapat 200 ang topup_min at false pa rin ang topup_on):
select (select value from public.settings where key = 'topup_min') as topup_min,
       (select value from public.settings where key = 'topup_on') as topup_on,
       (select value from public.settings where key = 'tx_reset_at') as tx_reset_at;
