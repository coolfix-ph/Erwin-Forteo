-- CoolFix 101: kasama na ang logo ng company sa tech_companies (099_tech_companies.sql), para logo ng company ang
-- pin ng online na technician nila sa mapa ng customer. Public na ang logo (avatars bucket, nasa listahan ng company).
-- Ligtas patakbuhin ulit.

drop function if exists public.tech_companies();
create function public.tech_companies() returns table (tech_id uuid, company text, logo text)
language sql stable security definer set search_path = public as $$
  select p.id, c.name, c.logo from public.profiles p
    join public.companies c on c.id = p.company_id and c.status = 'aprubado'
  where p.role = 'technician' and p.company_ok and auth.uid() is not null
$$;
revoke execute on function public.tech_companies() from public, anon;
grant execute on function public.tech_companies() to authenticated;
