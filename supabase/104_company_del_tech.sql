-- CoolFix 104: Delete button ng company para sa technician nila. HINDI binubura ng company ang account: tinatanggal agad
-- ang technician sa company (at ino-offline), at nagpapadala ng delete request sa admin (Admin → Reports, kategoryang
-- technician). Ang admin ang magbubura gamit ang Delete sa Admin → Technician. Ligtas patakbuhin ulit.

create or replace function public.company_del_tech(t uuid, why text) returns text
language plpgsql security definer set search_path = public as $$
declare p public.profiles; co text; w text := btrim(coalesce(why, '')); c text;
begin
  select name into co from public.companies where id = auth.uid();
  if co is null then raise exception 'Hindi company account ito'; end if;
  if char_length(w) < 10 or char_length(w) > 500 then raise exception 'Ilagay ang dahilan (10 hanggang 500 letra)'; end if;
  select * into p from public.profiles where id = t and company_id = auth.uid() and role = 'technician';
  if p.id is null then raise exception 'Wala ang technician na ito sa company mo'; end if;
  perform set_config('coolfix.rpc', '1', true);
  update public.profiles set online = false, company_ok = false, company_since = null, company_id = null, company_name = '' where id = t;
  perform set_config('coolfix.rpc', '', true);
  insert into public.reports (reporter_id, cat, body)
  values (auth.uid(), 'technician', left(format('DELETE REQUEST mula sa company na %s: burahin ang account ng technician na si %s (cellphone %s, email %s, ID %s). Natanggal na siya sa company. Dahilan: %s',
    co, p.name, coalesce(nullif(p.phone, ''), '—'), coalesce(nullif(p.email, ''), '—'), p.id, w), 1000))
  returning code into c;
  return c;
end $$;

revoke execute on function public.company_del_tech(uuid, text) from public, anon;
grant execute on function public.company_del_tech(uuid, text) to authenticated;
