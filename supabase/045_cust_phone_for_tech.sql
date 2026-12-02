-- CoolFix 045: makikita ng technician ang contact number ng customer na nag-book sa kanya.
-- Ang technician lang ng booking ang makakakita, at habang aktibo lang ang booking
-- (Bago, Tinanggap, Papunta na, Dumating na). Pagka-Natapos, Kinansela o Tinanggihan, nakatago na ulit.
-- Nakatago pa rin ang phone sa profiles table; dito lang ito makukuha. Ligtas patakbuhin ulit.

create or replace function public.tech_job_phones() returns table (booking_id bigint, phone text)
language sql stable security definer set search_path = public as $$
  select b.id, p.phone
    from public.bookings b
    join public.profiles p on p.id = b.customer_id
   where b.tech_id = auth.uid()
     and b.status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na')
     and coalesce(p.phone, '') <> '';
$$;
revoke execute on function public.tech_job_phones() from public, anon;
grant execute on function public.tech_job_phones() to authenticated;
