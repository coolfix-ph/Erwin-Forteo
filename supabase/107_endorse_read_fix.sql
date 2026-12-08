-- CoolFix 107: ayos sa 106 (Endorsements). Hindi makita ng technician (at ng company) ang mga endorsement
-- dahil binabasa ng security rule ang table na profiles, na hindi direktang mababasa ng naka-log in
-- ("permission denied for table profiles"). Ginagamit na ngayon ang maliit na helper na security definer.
-- Ligtas patakbuhin ulit. Kailangan muna ang 106_company_endorse.sql.

-- Company ng naka-log in na technician kung kumpirmado siya, o null.
create or replace function public.cf_my_co() returns uuid
language sql stable security definer set search_path = public as $$
  select company_id from public.profiles where id = auth.uid() and role = 'technician' and company_ok
$$;
revoke execute on function public.cf_my_co() from public, anon;
grant execute on function public.cf_my_co() to authenticated;

drop policy if exists "endorse read" on public.endorsements;
create policy "endorse read" on public.endorsements for select to authenticated using (
  company_id = auth.uid() or public.is_admin() or (tech_id = auth.uid() and company_id = public.cf_my_co())
);

-- Para makita mo kung pumasok: dapat true.
select to_regprocedure('public.cf_my_co()') is not null as cf_my_co;
