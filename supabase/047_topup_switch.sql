-- CoolFix 047: on/off ng top-up ng technician (admin → Wallet). Naka-OFF muna.
-- Habang naka-OFF: walang top-up (manwal na resibo o online) na matatanggap. Ang admin ang naglalagay ng
-- load at nagre-record ng remittance gamit ang "Magdagdag ng pera sa wallet" (wallet_adjust), na hindi apektado.
-- Ligtas itong patakbuhin nang higit sa isang beses (pero ibabalik nito sa OFF ang switch).

insert into public.settings (key, value) values ('topup_on', 'false'::jsonb)
on conflict (key) do update set value = 'false'::jsonb, updated_at = now();

create or replace function public.topup_switch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.cf_bool('topup_on', true) and not public.is_admin() then
    raise exception 'Naka-off muna ang top-up. Magbayad nang direkta sa CoolFix; ang admin ang maglalagay sa wallet mo';
  end if;
  return new;
end $$;
revoke execute on function public.topup_switch() from public, anon, authenticated;
drop trigger if exists topups_switch on public.topups;
create trigger topups_switch before insert on public.topups for each row execute function public.topup_switch();

-- Suriin:
select (select value from public.settings where key = 'topup_on') as topup_on,
       (select count(*) from pg_trigger where tgname = 'topups_switch') as may_trigger;
