-- CoolFix 115: LAHAT ng booking sa kumpirmadong technician ng aprubadong company ay dadaan muna sa company (114),
-- kahit saan nag-book ang customer ("I-book ngayon", pin sa mapa, I-book ulit, card ng technician).
-- Hindi kasama (diretso pa rin sa technician): warranty (babalikan ng parehong technician) at booking mula sa
-- inaprubahang quotation ng technician mismo. Ligtas patakbuhin ulit.

create or replace function public.co_hold_chk() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.co_hold is distinct from old.co_hold and coalesce(current_setting('coolfix.cofwd', true), '') <> '1' and not public.is_admin() then
      raise exception 'Bawal baguhin ang detalye ng booking';
    end if;
    return new;
  end if;
  if new.co_hold is null and new.warranty_of is null and new.quote_id is null then
    select p.company_id into new.co_hold from public.profiles p join public.companies c on c.id = p.company_id
     where p.id = new.tech_id and p.company_ok and c.status = 'aprubado';
  end if;
  if new.co_hold is not null and not exists (
       select 1 from public.profiles p join public.companies c on c.id = p.company_id
        where p.id = new.tech_id and p.company_id = new.co_hold and p.company_ok and c.status = 'aprubado') then
    raise exception 'Hindi ma-book ang company na ito. Pumili ng iba';
  end if;
  return new;
end $$;
revoke execute on function public.co_hold_chk() from public, anon, authenticated;
