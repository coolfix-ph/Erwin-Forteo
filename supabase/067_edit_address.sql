-- 067: Puwedeng palitan ng customer at technician ang address nila (may pin sa mapa).
--  * Customer: address + pin (profiles.addr, lat, lng). Ito na rin ang pin sa mapa ng technician (cust_pings),
--    at dito binabatay ang presyo (Metro Manila o Probinsya, cf_region sa 046) kapag walang ibang pin ang booking.
--  * Technician: bagong column na home_addr (pribado: sa technician at admin lang), at ang pin (lat, lng)
--    na ginagamit habang hindi naka-on ang GPS. Hindi ginagalaw ang "Lugar na sakop" (addr).
-- Ligtas patakbuhin ulit.

alter table public.profiles add column if not exists home_addr text not null default '';
-- Hindi isinasama ang home_addr sa column grant ng 007, kaya hindi ito nababasa ng ibang user.
-- Makukuha lang ito sa my_profile() at admin_profiles().

create or replace function public.set_my_address(a text, la double precision, ln double precision)
returns void
language plpgsql security definer set search_path = public as $$
declare me public.profiles; t text := left(btrim(coalesce(a, '')), 300);
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'Mag-login muna'; end if;
  if me.role not in ('customer', 'technician') then raise exception 'Para sa customer at technician lang ito'; end if;
  if (la is null) <> (ln is null) then raise exception 'Kulang ang pin'; end if;
  if la is not null and (la not between 4 and 22 or ln not between 115 and 128) then
    raise exception 'Nasa labas ng Pilipinas ang pin. Piliin ulit sa mapa';
  end if;
  if me.role = 'customer' then
    if length(t) < 5 then raise exception 'Ilagay ang buong address mo'; end if;
    update public.profiles set addr = t, lat = la, lng = ln where id = me.id;
    if la is not null then
      insert into public.cust_pings (user_id, lat, lng, seen_at, src)
      values (me.id, round(la::numeric, 3), round(ln::numeric, 3), now(), 'addr')
      on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, seen_at = now(), src = 'addr';
    end if;
  else
    update public.profiles set home_addr = t,
      lat = coalesce(la, lat), lng = coalesce(ln, lng)
    where id = me.id;
  end if;
end $$;
revoke execute on function public.set_my_address(text, double precision, double precision) from public, anon;
grant execute on function public.set_my_address(text, double precision, double precision) to authenticated;

-- Pagsubok (opsyonal):
-- select public.cf_region('', 14.5547, 121.0244) as makati_pin, public.cf_region('', 14.4296, 120.9367) as bacoor_pin;
