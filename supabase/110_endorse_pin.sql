-- CoolFix 110: pin sa mapa ng customer ng inquiry (tawag, Facebook, walk-in) sa endorsement.
-- Ang company ang nagpi-pin pagkatapos i-endorse; para eksakto rin ang direksyon ng technician kapag "Papunta na".
-- Sa endorsement na galing sa booking, ang pin ng booking ang gamit (109) at hindi ito napapalitan dito.
-- Ligtas patakbuhin ulit. Kailangan muna ang 109.

create or replace function public.company_endorse_pin(p_id bigint, p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_lat is null or p_lng is null or p_lat not between 4 and 22 or p_lng not between 116 and 127 then
    raise exception 'Mali ang pin. I-pin ang lugar ng customer sa Pilipinas';
  end if;
  update public.endorsements set cust_lat = p_lat, cust_lng = p_lng, updated_at = now()
   where id = p_id and company_id = auth.uid() and booking_id is null and status not in ('Natapos', 'Binawi');
  if not found then raise exception 'Hindi mapalitan ang pin ng endorsement na ito'; end if;
end $$;

revoke execute on function public.company_endorse_pin(bigint, double precision, double precision) from public, anon;
grant execute on function public.company_endorse_pin(bigint, double precision, double precision) to authenticated;
