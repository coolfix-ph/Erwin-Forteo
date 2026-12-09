-- CoolFix 113: makapag-message ang customer sa company mismo (hindi lang sa technician).
-- Ginagamit ang parehong conversations: customer_id = customer, tech_id = company (aprubado). Ang company ang
-- sumasagot bilang 't'. Pareho pa rin ang dati: customer → technician, at technician → customer na may booking sa kanya.
-- Ligtas patakbuhin ulit.

-- Puwedeng kausapin: technician, o company na aprubado. (security definer: hindi nababasa ng customer ang profile ng company.)
create or replace function public.cf_chat_target(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = t
    and (p.role = 'technician' or (p.role = 'company' and exists (select 1 from public.companies co where co.id = p.id and co.status = 'aprubado'))))
$$;
revoke execute on function public.cf_chat_target(uuid) from public, anon;
grant execute on function public.cf_chat_target(uuid) to authenticated;

drop policy if exists "conv insert" on public.conversations;
create policy "conv insert" on public.conversations for insert to authenticated
  with check (
    (customer_id = auth.uid() and public.cf_chat_target(tech_id))
    or (tech_id = auth.uid()
      and exists (select 1 from public.bookings b where b.tech_id = auth.uid() and b.customer_id = conversations.customer_id)));
