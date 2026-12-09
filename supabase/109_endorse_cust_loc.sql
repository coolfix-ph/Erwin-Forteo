-- CoolFix 109: eksaktong lokasyon ng customer sa endorsement na galing sa CoolFix booking (106).
-- Kinokopya ang naka-pin na lokasyon ng booking (cust_lat/cust_lng), para eksakto ang mapa ng technician kapag
-- "Papunta na" siya, at para makita ng company ang layo ng technician sa customer. Inquiry: walang lokasyon (address lang).
-- Ligtas patakbuhin ulit. Kailangan muna ang 106.

alter table public.endorsements add column if not exists cust_lat double precision;
alter table public.endorsements add column if not exists cust_lng double precision;

create or replace function public.endorse_cust_loc() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.booking_id is not null then
    select cust_lat, cust_lng into new.cust_lat, new.cust_lng from public.bookings where id = new.booking_id;
  else
    new.cust_lat := null; new.cust_lng := null;
  end if;
  return new;
end $$;
drop trigger if exists endorse_cust_loc on public.endorsements;
create trigger endorse_cust_loc before insert or update of booking_id on public.endorsements
  for each row execute function public.endorse_cust_loc();
revoke execute on function public.endorse_cust_loc() from public, anon, authenticated;

-- Mga dati nang endorsement na galing sa booking.
update public.endorsements e set cust_lat = b.cust_lat, cust_lng = b.cust_lng
  from public.bookings b where b.id = e.booking_id and e.cust_lat is null;
