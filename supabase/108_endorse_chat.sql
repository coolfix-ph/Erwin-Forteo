-- CoolFix 108: ma-message ng technician ang customer ng endorsement na galing sa CoolFix booking (106).
-- Binubuksan (o ginagawa) ang chat ng customer ng booking at ng technician na pinasahan. Hindi nito inililipat ang booking.
-- Bukas pa dapat ang endorsement (hindi Binawi o Hindi kaya) at kumpirmadong technician pa siya ng company.
-- Ligtas patakbuhin ulit. Kailangan muna ang 106.

create or replace function public.endorse_chat(p_id bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare e public.endorsements; b public.bookings; c uuid;
begin
  select en.* into e from public.endorsements en join public.profiles p on p.id = en.tech_id
   where en.id = p_id and en.tech_id = auth.uid() and p.company_id = en.company_id and p.company_ok;
  if e.id is null then raise exception 'Wala ang endorsement na ito'; end if;
  if e.status in ('Binawi', 'Hindi kaya') then raise exception 'Sarado na ang endorsement na ito'; end if;
  select * into b from public.bookings where id = e.booking_id;
  if b.id is null then raise exception 'Walang CoolFix booking ang endorsement na ito. Tawagan ang customer sa cellphone'; end if;
  insert into public.conversations (customer_id, tech_id, cust_name, tech_name)
  values (b.customer_id, auth.uid(), b.cust_name, (select name from public.profiles where id = auth.uid()))
  on conflict (customer_id, tech_id) do nothing;
  select id into c from public.conversations where customer_id = b.customer_id and tech_id = auth.uid();
  return c;
end $$;

revoke execute on function public.endorse_chat(bigint) from public, anon;
grant execute on function public.endorse_chat(bigint) to authenticated;
