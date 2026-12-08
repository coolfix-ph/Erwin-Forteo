-- CoolFix 100: Online/Offline switch ng company. Kapag Offline ang company, ino-offline ang lahat ng kumpirmadong
-- technician nila, at hindi sila makakapag-online o ma-book (maliban sa warranty) hangga't hindi ito ibinabalik sa Online.
-- Ligtas patakbuhin ulit. Kailangan muna ang 098 (cf_tech_co).

alter table public.companies add column if not exists off boolean not null default false;

create or replace function public.company_set_online(p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  update public.companies set off = not coalesce(p_on, false) where id = auth.uid();
  if not coalesce(p_on, false) then
    update public.profiles set online = false where online and company_id = auth.uid() and company_ok and role = 'technician';
  end if;
  return coalesce(p_on, false);
end $$;

-- Company ng technician kung naka-Offline ito, o null.
create or replace function public.cf_co_off(t uuid) returns text
language sql stable security definer set search_path = public as $$
  select name from public.companies where id = public.cf_tech_co(t) and off
$$;

create or replace function public.co_off_online() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is not null and not public.is_admin() and new.role = 'technician' and new.online and not old.online then
    c := public.cf_co_off(new.id);
    if c is not null then raise exception 'Naka-Offline ang company mo (%). Sabihan sila na i-Online ito para makapag-online ka', c; end if;
  end if;
  return new;
end $$;
drop trigger if exists co_off_online on public.profiles;
create trigger co_off_online before update on public.profiles for each row execute function public.co_off_online();

create or replace function public.co_off_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.warranty_of is null and public.cf_co_off(new.tech_id) is not null then
    raise exception 'Hindi available ngayon ang technician na ito. Pumili ng iba';
  end if;
  return new;
end $$;
drop trigger if exists co_off_booking on public.bookings;
create trigger co_off_booking before insert on public.bookings for each row execute function public.co_off_booking();

revoke execute on function public.cf_co_off(uuid), public.co_off_online(), public.co_off_booking() from public, anon, authenticated;
revoke execute on function public.company_set_online(boolean) from public, anon;
grant execute on function public.company_set_online(boolean) to authenticated;
