-- CoolFix 022: pwedeng burahin ng admin ang technician na hindi naaprubahan (kulang, sinusuri o tinanggihan),
-- para makagawa siya ulit ng bagong account gamit ang parehong email.
-- Binubura ang login (auth.users), kaya kasama nang nabubura ang profile at lahat ng naka-link dito.
-- Hindi pwede kung may booking na ang technician, para hindi mabura ang history ng customer.
-- Patakbuhin PAGKATAPOS ng 021_service_reports.sql. Ligtas patakbuhin ulit.

-- Admin: pwedeng burahin ang mga file sa tech-docs (bago burahin ang account)
drop policy if exists "tech-docs admin delete" on storage.objects;
create policy "tech-docs admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'tech-docs' and public.is_admin());

create or replace function public.admin_delete_tech(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng magbura ng account'; end if;
  select * into p from public.profiles where id = t;
  if p.id is null then raise exception 'Wala nang ganitong account'; end if;
  if p.role <> 'technician' then raise exception 'Technician lang ang pwedeng burahin dito'; end if;
  if coalesce(p.doc_status, 'kulang') = 'aprubado' then raise exception 'Aprubado ang technician na ito. Hindi ito pwedeng burahin dito'; end if;
  if exists (select 1 from public.bookings b where b.tech_id = t) then raise exception 'May booking na ang technician na ito, kaya hindi ito pwedeng burahin'; end if;
  delete from auth.users where id = t;
end $$;
revoke execute on function public.admin_delete_tech(uuid) from public, anon;
grant execute on function public.admin_delete_tech(uuid) to authenticated;
