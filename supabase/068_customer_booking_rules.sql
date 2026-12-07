-- 068: Customer booking at billing revisions.
--  #11 Wala nang dagdag na 8% tax kapag humingi ng Service Receipt ang customer.
--      Ginagawang 0 ang receipt_tax_pct, kaya 0 na rin ang tax_amt na kinukuwenta ng 056 pagka-Natapos,
--      at wala nang ibabawas na tax sa wallet ng technician. Hindi ginagalaw ang mga lumang natapos na booking.
--  #13 Kapag may technician nang tumanggap ng booking ng customer (Tinanggap, Papunta na, Dumating na),
--      hindi muna siya makakapag-book ulit hangga't hindi ito natatapos o nakakansela
--      (customer man o technician ang nagkansela). Hindi kasama ang warranty (libreng balik).
-- Ligtas patakbuhin ulit.

-- #11
insert into public.settings (key, value) values ('receipt_tax_pct', '0'::jsonb)
  on conflict (key) do update set value = '0'::jsonb;

-- #13
create or replace function public.booking_one_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.warranty_of is null and exists (
       select 1 from public.bookings
        where customer_id = new.customer_id
          and status in ('Tinanggap', 'Papunta na', 'Dumating na')
          and warranty_of is null) then
    raise exception 'May tinanggap ka nang booking. I-cancel muna ito o hintaying matapos bago mag-book ulit';
  end if;
  return new;
end $$;
drop trigger if exists bookings_one_active on public.bookings;
create trigger bookings_one_active before insert on public.bookings
  for each row execute function public.booking_one_active();
