-- CoolFix 099: hanapin ng customer ang technician gamit ang pangalan ng business o company nila.
-- Ibinabalik lang ang ID ng technician at ang pangalan ng company, para lang sa technician na
-- KUMPIRMADO ng company (company_ok) at sa company na APRUBADO ng CoolFix. Hindi kasama ang company
-- name na basta tinype lang ng technician (hindi naka-register sa CoolFix).
-- Ang pangalan ng aprubadong company ay nakikita na rin sa sign-up (company_list), kaya walang bagong
-- impormasyong lumalabas. Ligtas patakbuhin ulit. Kailangan muna ang 018_company_site.sql.

create or replace function public.tech_companies() returns table (tech_id uuid, company text)
language sql stable security definer set search_path = public as $$
  select p.id, c.name from public.profiles p
    join public.companies c on c.id = p.company_id and c.status = 'aprubado'
  where p.role = 'technician' and p.company_ok and auth.uid() is not null
$$;
revoke execute on function public.tech_companies() from public, anon;
grant execute on function public.tech_companies() to authenticated;

-- Para makita mo kung pumasok: dapat true ang lumabas.
select to_regprocedure('public.tech_companies()') is not null as tech_companies;
