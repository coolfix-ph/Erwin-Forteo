-- CoolFix 036: pwedeng palitan ng admin ang password ng technician (pansamantalang password).
-- Hindi makikita ng kahit sino ang lumang password: naka-hash (bcrypt) ito sa Supabase.
-- Ang reset link sa email ay gamit ang built-in na Supabase reset, kaya walang SQL para doon.
-- Patakbuhin PAGKATAPOS ng 035_wallet500_edits_incidents.sql. Ligtas patakbuhin ulit.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_set_tech_password(t uuid, pw text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng magpalit ng password'; end if;
  select * into p from public.profiles where id = t;
  if p.id is null then raise exception 'Wala nang ganitong account'; end if;
  if p.role <> 'technician' then raise exception 'Technician lang ang mapapalitan ng password dito'; end if;
  if pw is null or length(pw) < 8 then raise exception 'Hindi bababa sa 8 character ang password'; end if;
  if length(pw) > 72 then raise exception 'Masyadong mahaba ang password (hanggang 72 character)'; end if;
  -- Bagong password (bcrypt, gaya ng Supabase Auth). Kinukumpirma na rin ang email,
  -- dahil ang admin na mismo ang nagbigay ng login sa technician.
  update auth.users
     set encrypted_password = extensions.crypt(pw, extensions.gen_salt('bf', 10)),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         updated_at = now()
   where id = t;
  if not found then raise exception 'Walang login ang account na ito'; end if;
  -- I-log out ang technician sa lahat ng device, para ang bagong password na ang gagamitin.
  delete from auth.sessions where user_id = t;
end $$;
revoke execute on function public.admin_set_tech_password(uuid, text) from public, anon;
grant execute on function public.admin_set_tech_password(uuid, text) to authenticated;
