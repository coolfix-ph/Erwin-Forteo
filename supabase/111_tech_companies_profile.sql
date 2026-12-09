-- CoolFix 111: profile ng company sa paghahanap ng customer. Kasama na sa tech_companies (099, 101) ang ID at
-- address ng aprubadong company, para maipakita ang company mismo (logo, pangalan, address, mga technician nila)
-- kapag hinanap ng customer ang pangalan ng company. Ligtas patakbuhin ulit.

drop function if exists public.tech_companies();
create function public.tech_companies() returns table (tech_id uuid, company text, logo text, co_id uuid, co_addr text)
language sql stable security definer set search_path = public as $$
  select p.id, c.name, c.logo, c.id, c.addr from public.profiles p
    join public.companies c on c.id = p.company_id and c.status = 'aprubado'
  where p.role = 'technician' and p.company_ok and auth.uid() is not null
$$;
revoke execute on function public.tech_companies() from public, anon;
grant execute on function public.tech_companies() to authenticated;
