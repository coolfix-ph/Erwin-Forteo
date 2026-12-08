-- CoolFix 104: pin ng address sa mapa mula sa sign-up (customer, technician, company).
-- Sa sign-up, hinahanap ng user ang address nila sa mapa at itinatapat ang pin. Ipinapadala ng app ang pin
-- bilang pin_lat at pin_lng sa metadata ng sign-up. Ang trigger na ito ang nagse-save nito:
--  * lahat: profiles.lat, profiles.lng (customer: pin ng bahay; technician: pin kapag naka-off ang GPS, katulad ng 067)
--  * customer: cust_pings din (katulad ng set_my_address sa 067), para lumabas sa mapa ng technician
--  * company: bagong companies.lat, companies.lng (lokasyon ng negosyo)
-- Hindi kailanman pinipigilan ng trigger na ito ang sign-up: kapag mali o wala ang pin, nilalaktawan lang.
-- Ligtas patakbuhin ulit. Kailangan muna ang 018, 038 at 067.

alter table public.companies add column if not exists lat double precision;
alter table public.companies add column if not exists lng double precision;

create or replace function public.cf_signup_pin() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  la double precision; ln double precision; r text;
begin
  begin
    la := nullif(m->>'pin_lat', '')::double precision;
    ln := nullif(m->>'pin_lng', '')::double precision;
  exception when others then return new;
  end;
  -- Dapat nasa Pilipinas ang pin (kapareho ng hangganan sa set_my_address).
  if la is null or ln is null or la not between 4 and 22 or ln not between 115 and 128 then return new; end if;
  begin
    update public.profiles set lat = la, lng = ln where id = new.id returning role into r;
    if r = 'customer' then
      insert into public.cust_pings (user_id, lat, lng, seen_at, src)
      values (new.id, round(la::numeric, 3), round(ln::numeric, 3), now(), 'addr')
      on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, seen_at = now(), src = 'addr';
    elsif r = 'company' then
      update public.companies set lat = la, lng = ln where id = new.id;
    end if;
  exception when others then
    raise warning 'cf_signup_pin: %', sqlerrm;
  end;
  return new;
end $$;

-- "zz_pin": tumatakbo pagkatapos ng on_auth_user_created (gumagawa ng profile) at on_auth_user_zz_ids (050/068).
drop trigger if exists on_auth_user_zz_pin on auth.users;
create trigger on_auth_user_zz_pin after insert on auth.users
  for each row execute function public.cf_signup_pin();

revoke execute on function public.cf_signup_pin() from public, anon, authenticated;

-- Pagsubok (opsyonal): pagkatapos mag-sign up na may pin sa mapa,
-- select id, role, addr, lat, lng from public.profiles order by created_at desc limit 5;
