-- CoolFix 091: E-signature ng customer at technician sa resibo.
-- Patakbuhin sa Supabase SQL Editor. Ligtas patakbuhin ulit.
--
--  - Bawat booking: isang pirma ng customer at isang pirma ng technician (PNG mula sa signature pad ng app).
--  - Pwedeng pumirma kapag "Dumating na" o "Natapos" ang booking.
--  - Technician: siya lang ang pipirma sa linya ng technician.
--  - Customer: pipirma sa sarili niyang app, o sa phone ng technician (iaabot ng technician ang phone).
--  - Kapag may pirma na, hindi na mapapalitan (para hindi magalaw ang napirmahang resibo).
--  - Nakikita ng customer, technician ng booking at admin.

create table if not exists public.booking_signatures (
  booking_id bigint not null references public.bookings(id) on delete cascade,
  who text not null check (who in ('customer', 'tech')),
  name text not null default '',
  img text not null,
  signed_by uuid references public.profiles(id) on delete set null,
  signed_at timestamptz not null default now(),
  primary key (booking_id, who)
);
alter table public.booking_signatures enable row level security;

drop policy if exists "sig read" on public.booking_signatures;
create policy "sig read" on public.booking_signatures for select to authenticated using (
  public.is_admin() or exists (
    select 1 from public.bookings b where b.id = booking_id and auth.uid() in (b.customer_id, b.tech_id)
  )
);
-- Walang direktang insert/update/delete: dadaan lang sa sign_booking().
revoke insert, update, delete on public.booking_signatures from anon, authenticated;
grant select on public.booking_signatures to authenticated;

create or replace function public.sign_booking(bid bigint, p_who text, p_img text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare b public.bookings; t timestamptz := now();
begin
  select * into b from public.bookings where id = bid;
  if b.id is null then raise exception 'Walang ganitong booking'; end if;
  if p_who not in ('customer', 'tech') then raise exception 'Mali ang pipirma'; end if;
  if p_who = 'tech' and auth.uid() is distinct from b.tech_id then
    raise exception 'Ang technician lang ng booking ang pwedeng pumirma dito';
  end if;
  if p_who = 'customer' and auth.uid() is distinct from b.customer_id and auth.uid() is distinct from b.tech_id then
    raise exception 'Ang customer lang ng booking ang pwedeng pumirma dito';
  end if;
  if b.status not in ('Dumating na', 'Natapos') then
    raise exception 'Pwedeng pumirma kapag dumating na ang technician o tapos na ang trabaho';
  end if;
  if p_img is null or p_img !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or length(p_img) > 300000 then
    raise exception 'Mali ang pirma. Subukan ulit';
  end if;
  if exists (select 1 from public.booking_signatures where booking_id = bid and who = p_who) then
    raise exception 'May pirma na dito';
  end if;
  insert into public.booking_signatures (booking_id, who, name, img, signed_by, signed_at)
  values (bid, p_who, case when p_who = 'tech' then coalesce(b.tech_name, '') else coalesce(b.cust_name, '') end, p_img, auth.uid(), t);
  return t;
end $$;
revoke execute on function public.sign_booking(bigint, text, text) from public, anon;
grant execute on function public.sign_booking(bigint, text, text) to authenticated;

-- Silipin: dapat may lumabas na isang row.
select 'booking_signatures' as ok, count(*) as pirma from public.booking_signatures;
