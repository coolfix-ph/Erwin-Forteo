-- 065: Security pass (revision item #27, Dec 2026)
-- Ligtas patakbuhin ulit. Walang binabagong lumang data.
--
-- 1) Trigger functions: hindi dapat matawag bilang RPC (/rest/v1/rpc/...).
-- 2) Pangalan: tinatanggal ang < at > sa pangalan (proteksyon sa HTML/script injection), max 80 character.
-- 3) Rate limit laban sa spam/bot: chat, report at booking.

-- 1) Trigger functions: alisin ang EXECUTE sa public/anon/authenticated
revoke execute on function public.auto_approve_id_only() from public, anon, authenticated;
revoke execute on function public.guard_tech_cert() from public, anon, authenticated;

-- 2) Linisin ang pangalan bago i-save
create or replace function public.clean_name_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'profiles' then
    new.name := left(btrim(regexp_replace(coalesce(new.name, ''), '[<>[:cntrl:]]', '', 'g')), 80);
    new.company_name := left(btrim(regexp_replace(coalesce(new.company_name, ''), '[<>[:cntrl:]]', '', 'g')), 80);
  elsif tg_table_name = 'companies' then
    new.name := left(btrim(regexp_replace(coalesce(new.name, ''), '[<>[:cntrl:]]', '', 'g')), 80);
  end if;
  return new;
end $$;
revoke execute on function public.clean_name_fields() from public, anon, authenticated;

drop trigger if exists profiles_aa_clean_name on public.profiles;
create trigger profiles_aa_clean_name before insert or update of name, company_name on public.profiles
  for each row execute function public.clean_name_fields();
drop trigger if exists companies_aa_clean_name on public.companies;
create trigger companies_aa_clean_name before insert or update of name on public.companies
  for each row execute function public.clean_name_fields();

-- 3) Rate limits (admin at server/cron ay hindi sakop)
create or replace function public.rate_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_table_name = 'messages' then
    if (select count(*) from public.messages where conv_id = new.conv_id and created_at > now() - interval '1 minute') >= 30 then
      raise exception 'Masyadong mabilis ang pagpapadala. Maghintay ng isang minuto';
    end if;
  elsif tg_table_name = 'reports' then
    if (select count(*) from public.reports where reporter_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
      raise exception 'Masyadong maraming report ngayong araw. Subukan ulit bukas';
    end if;
  elsif tg_table_name = 'bookings' then
    if (select count(*) from public.bookings where customer_id = auth.uid() and created_at > now() - interval '1 hour') >= 8 then
      raise exception 'Masyadong maraming booking sa loob ng isang oras. Subukan ulit mamaya';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.rate_guard() from public, anon, authenticated;

drop trigger if exists messages_rate on public.messages;
create trigger messages_rate before insert on public.messages for each row execute function public.rate_guard();
drop trigger if exists reports_rate on public.reports;
create trigger reports_rate before insert on public.reports for each row execute function public.rate_guard();
drop trigger if exists bookings_rate on public.bookings;
create trigger bookings_rate before insert on public.bookings for each row execute function public.rate_guard();
