-- CoolFix 055: sign-up ng customer at account (revision #1, #7, #16, #20).
-- 1. Sarado muna ang sign-up ng Company ("Soon to open").
-- 2. Customer: required ang contact number (09XXXXXXXXX) at Facebook account. Opsyonal ang Valid ID (profiles.docs.cid).
-- 3. Nakalimutan ang email: hanapin ang email gamit ang mobile number (naka-mask, may limit).
-- 4. Burahin ang sariling customer account.

-- 1 at 2: sinusuri bago gawin ang login (auth.users).
create or replace function public.cf_signup_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); fb text := trim(coalesce(m->>'facebook', ''));
begin
  if m->>'role' = 'company' then
    raise exception 'Soon to open: hindi pa bukas ang sign-up para sa Company / Business owner';
  end if;
  -- Ang app ay laging nagpapadala ng role. Ang Google sign-in (walang role) ay dumadaan sa ibang daloy.
  if m->>'role' = 'customer' then
    if coalesce(m->>'phone', '') !~ '^09[0-9]{9}$' then
      raise exception 'Kailangan ang mobile number (hal. 09171234567)';
    end if;
    if char_length(fb) < 5 or char_length(fb) > 200
       or fb !~* '^(https?://)?((www|m|web)\.)?(facebook\.com|fb\.com|fb\.me)/[^ ]+$' then
      raise exception 'Kailangan ang link ng Facebook account mo (hal. facebook.com/juan.delacruz)';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists cf_signup_rules on auth.users;
create trigger cf_signup_rules before insert on auth.users for each row execute function public.cf_signup_rules();

-- Pagkatapos magawa ang profile (on_auth_user_created): i-save ang Facebook ng customer sa profiles.socials.
create or replace function public.cf_signup_cust()
returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); fb text := left(trim(coalesce(m->>'facebook', '')), 200);
begin
  if m->>'role' = 'customer' and fb <> '' then
    if fb !~* '^https?://' then fb := 'https://' || fb; end if;
    update public.profiles set socials = coalesce(socials, '{}'::jsonb) || jsonb_build_object('facebook', fb)
     where id = new.id and role = 'customer';
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_zcust on auth.users;
create trigger on_auth_user_zcust after insert on auth.users for each row execute function public.cf_signup_cust();

-- 3. Nakalimutan ang email. Ibinabalik lang ang naka-mask na email (hal. ma***@gm***.com), at
--    hanggang 5 subok lang kada number kada oras para hindi magamit sa paghahanap ng tao.
create table if not exists public.email_lookups (phone text not null, at timestamptz not null default now());
alter table public.email_lookups enable row level security;
create index if not exists email_lookups_phone_at on public.email_lookups (phone, at);

create or replace function public.find_login_email(p text)
returns setof text language plpgsql security definer set search_path = public as $$
declare d text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if d like '63%' then d := substr(d, 3); end if;
  if d like '0%' then d := substr(d, 2); end if;
  d := '0' || d;
  if d !~ '^09[0-9]{9}$' then raise exception 'Mali ang mobile number. Hal. 09171234567'; end if;
  delete from public.email_lookups where at < now() - interval '1 day';
  if (select count(*) from public.email_lookups where phone = d and at > now() - interval '1 hour') >= 5 then
    raise exception 'Masyadong maraming subok. Subukan ulit pagkalipas ng isang oras';
  end if;
  insert into public.email_lookups (phone) values (d);
  return query
    select left(split_part(u.email, '@', 1), 2) || '***@' || left(split_part(u.email, '@', 2), 2) || '***.'
           || reverse(split_part(reverse(u.email), '.', 1))
      from public.profiles pr join auth.users u on u.id = pr.id
     where pr.phone = d and pr.role in ('customer', 'technician') and u.email not like 'deleted-%@deleted.coolfix'
     order by pr.created_at limit 3;
end $$;
revoke all on function public.find_login_email(text) from public;
grant execute on function public.find_login_email(text) to anon, authenticated;

-- 4. Burahin ang sariling customer account.
--    Walang booking: buburahin nang buo. May booking: buburahin ang personal na impormasyon at ang login,
--    pero maiiwan ang record ng booking at bayad (para sa technician at sa batas).
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'Walang account'; end if;
  if me.role <> 'customer' then raise exception 'Customer account lang ang pwedeng burahin dito'; end if;
  if exists (select 1 from public.bookings where customer_id = me.id and status in ('Bago','Tinanggap','Papunta na','Dumating na')) then
    raise exception 'May aktibo ka pang booking. Tapusin o kanselahin muna ito bago burahin ang account';
  end if;
  if not exists (select 1 from public.bookings where customer_id = me.id) then
    delete from auth.users where id = me.id;
    return;
  end if;
  delete from public.push_subs where user_id = me.id;
  delete from public.saved_techs where customer_id = me.id;
  delete from public.cust_pings where user_id = me.id;
  update public.repeat_plans set active = false where customer_id = me.id;
  update public.profiles set name = 'Binurang account', phone = '', addr = '', lat = null, lng = null,
         socials = '{}'::jsonb, docs = '{}'::jsonb, avatar = null, bio = ''
   where id = me.id;
  update auth.users set email = 'deleted-' || me.id || '@deleted.coolfix', phone = null,
         raw_user_meta_data = '{}'::jsonb, encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         banned_until = 'infinity'
   where id = me.id;
  delete from auth.sessions where user_id = me.id;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
