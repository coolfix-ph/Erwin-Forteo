-- CoolFix 122: pwedeng burahin ng admin ang customer kahit may aktibong booking.
-- Kapag p_cancel = true, kinakansela muna ang mga aktibong booking (may abiso sa technician o company, walang
-- cancellation fee), saka buburahin ang account gaya ng dati (070). Kapag false (default), haharangin pa rin,
-- kaya gumagana pa rin ang lumang bersyon ng app. Ligtas patakbuhin ulit.
begin;
drop function if exists public.admin_delete_customer(uuid);
create or replace function public.admin_delete_customer(t uuid, p_cancel boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare p public.profiles; ids bigint[]; e public.endorsements;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng magbura ng account'; end if;
  select * into p from public.profiles where id = t for update;
  if p.id is null then raise exception 'Wala nang ganitong account'; end if;
  if p.role <> 'customer' then raise exception 'Customer lang ang pwedeng burahin dito'; end if;
  select array_agg(id) into ids from public.bookings
   where customer_id = t and status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na');
  if ids is not null then
    if not coalesce(p_cancel, false) then
      raise exception 'May aktibong booking pa ang customer na ito. Hintaying matapos o ma-cancel muna';
    end if;
    -- Kanselahin habang nasa profile pa ang pangalan. Ang triggers ang bahala sa abiso, reward at credit.
    update public.bookings set status = 'Kinansela'
     where id = any(ids) and status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na');
    -- Technician na pinasahan ng company: bawiin din (kapareho ng company_endorse_cancel sa 106).
    for e in update public.endorsements set status = 'Binawi', updated_at = now()
              where booking_id = any(ids) and status in ('Bago', 'Tinanggap', 'Papunta na') returning * loop
      perform public.cf_push(e.tech_id, 'Binawi ang endorsement ' || e.code, e.cust_name || ' · hindi mo na kailangang puntahan', './', 'en');
    end loop;
    -- Bumubukas ulit ang quotation kapag kinansela ang booking; isara dahil wala na ang customer.
    update public.quote_requests set status = 'kinansela', updated_at = now()
     where customer_id = t and status in ('hinihintay', 'may_presyo');
  end if;
  if not exists (select 1 from public.bookings where customer_id = t) then
    delete from auth.users where id = t;
    return 'deleted';
  end if;
  delete from public.push_subs where user_id = t;
  delete from public.saved_techs where customer_id = t;
  delete from public.cust_pings where user_id = t;
  update public.repeat_plans set active = false where customer_id = t;
  update public.profiles set name = 'Binurang account', phone = '', addr = '', lat = null, lng = null,
         socials = '{}'::jsonb, docs = '{}'::jsonb, avatar = null, bio = ''
   where id = t;
  update auth.users set email = 'deleted-' || t || '@deleted.coolfix', phone = null,
         raw_user_meta_data = '{}'::jsonb, encrypted_password = extensions.crypt(gen_random_uuid()::text, extensions.gen_salt('bf')),
         banned_until = 'infinity'
   where id = t;
  delete from auth.sessions where user_id = t;
  return 'anonymized';
end $$;
revoke execute on function public.admin_delete_customer(uuid, boolean) from public, anon;
grant execute on function public.admin_delete_customer(uuid, boolean) to authenticated;
commit;
notify pgrst, 'reload schema';

-- Check (dapat 1 row: t uuid, p_cancel boolean DEFAULT false):
select pg_get_function_arguments(oid) as args from pg_proc where proname = 'admin_delete_customer';
