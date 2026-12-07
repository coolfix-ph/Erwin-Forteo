-- CoolFix 056: booking ng customer (revision #15, #19, #26).
-- #19 Palitan ng customer ang petsa at oras ng booking (habang Bago o Tinanggap pa).
-- #15 Cancellation fee: kapag tinanggap na ng technician ang booking (Tinanggap o Papunta na) at kinansela ng customer.
--     Idinadagdag ito sa susunod na booking ng customer (cancel_due), kinokolekta ng technician na iyon,
--     at awtomatikong ibinibigay sa wallet ng technician na kinanselahan.
-- #26 Service Receipt: kapag hiniling ng customer, may dagdag na 8% tax sa kabuuang bill (tax_amt).
--     Hindi ito kasama sa commission. Ibinabawas sa wallet ng technician dahil sa CoolFix ito napupunta.
-- Hiwalay na triggers ito, kaya hindi pinapalitan ang guard_booking, lock_booking, money_booking at settle_booking.
-- Gumagamit ang resched_booking ng flag na coolfix.sched (mula sa 051 ng technician revisions) para payagan ang sched_at.

alter table public.bookings add column if not exists want_receipt boolean not null default false;
alter table public.bookings add column if not exists tax_amt integer not null default 0;
alter table public.bookings add column if not exists cancel_fee integer not null default 0;
alter table public.bookings add column if not exists cancel_due integer not null default 0;
alter table public.bookings add column if not exists cancel_paid_by bigint references public.bookings(id) on delete set null;
create index if not exists bookings_cancel_paid_by on public.bookings (cancel_paid_by) where cancel_paid_by is not null;

insert into public.settings (key, value) values ('cancel_fee', '100'::jsonb) on conflict (key) do nothing;
insert into public.settings (key, value) values ('receipt_tax_pct', '8'::jsonb) on conflict (key) do nothing;

-- Bagong booking: hindi pwedeng itakda ng app ang tax, fee at utang; ang server ang nagkukuwenta.
create or replace function public.cf_booking_ins()
returns trigger language plpgsql security definer set search_path = public as $$
declare due integer;
begin
  new.want_receipt := coalesce(new.want_receipt, false);
  new.tax_amt := 0; new.cancel_fee := 0; new.cancel_paid_by := null; new.cancel_due := 0;
  if new.warranty_of is null then
    select coalesce(sum(cancel_fee), 0) into due from public.bookings
     where customer_id = new.customer_id and status = 'Kinansela' and cancel_fee > 0 and cancel_paid_by is null;
    new.cancel_due := due;
  end if;
  return new;
end $$;
drop trigger if exists bookings_prep_zcf on public.bookings;
create trigger bookings_prep_zcf before insert on public.bookings for each row execute function public.cf_booking_ins();

create or replace function public.cf_booking_ins_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cancel_due > 0 then
    perform set_config('coolfix.cf', '1', true);
    update public.bookings set cancel_paid_by = new.id
     where customer_id = new.customer_id and status = 'Kinansela' and cancel_fee > 0 and cancel_paid_by is null and id <> new.id;
    perform set_config('coolfix.cf', '', true);
  end if;
  return null;
end $$;
drop trigger if exists bookings_zcf_after_ins on public.bookings;
create trigger bookings_zcf_after_ins after insert on public.bookings for each row execute function public.cf_booking_ins_after();

-- Update: tumatakbo pagkatapos ng money_booking (alphabetical), kaya alam na ang final_amt.
create or replace function public.cf_booking_upd()
returns trigger language plpgsql security definer set search_path = public as $$
declare sys boolean := auth.uid() is null or public.is_admin() or coalesce(current_setting('coolfix.cf', true), '') = '1';
begin
  if not sys then
    new.tax_amt := old.tax_amt; new.cancel_fee := old.cancel_fee;
    new.cancel_due := old.cancel_due; new.cancel_paid_by := old.cancel_paid_by;
    if coalesce(current_setting('coolfix.receipt', true), '') <> '1' then new.want_receipt := old.want_receipt; end if;
  end if;
  -- Cancellation fee: kinansela ng customer pagkatapos itong tanggapin ng technician.
  if new.status = 'Kinansela' and old.status in ('Tinanggap', 'Papunta na') and auth.uid() = old.customer_id
     and old.warranty_of is null then
    new.cancel_fee := greatest(0, round(public.cf_num('cancel_fee', 100)))::integer;
  end if;
  -- 8% tax kapag may Service Receipt, kinukuwenta pagka-Natapos.
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' then
    new.tax_amt := case when new.want_receipt then
      greatest(0, round((coalesce(new.final_amt, new.amt + new.extra_amt) + new.booking_fee - new.discount)
                        * public.cf_num('receipt_tax_pct', 8) / 100.0))::integer else 0 end;
  end if;
  return new;
end $$;
drop trigger if exists bookings_money_zcf on public.bookings;
create trigger bookings_money_zcf before update on public.bookings for each row execute function public.cf_booking_upd();

create or replace function public.cf_booking_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  -- Na-cancel o tinanggihan ang booking na sumalo ng cancellation fee: ibalik para sa susunod na booking.
  if new.status in ('Kinansela', 'Tinanggihan') and old.status not in ('Kinansela', 'Tinanggihan', 'Natapos') and old.cancel_due > 0 then
    perform set_config('coolfix.cf', '1', true);
    update public.bookings set cancel_paid_by = null where cancel_paid_by = new.id;
    perform set_config('coolfix.cf', '', true);
  end if;
  if new.status = 'Natapos' and old.status is distinct from 'Natapos'
     and not exists (select 1 from public.wallet_tx where booking_id = new.id and kind = 'adjust'
                     and (note like '8% tax (Service Receipt)%' or note like 'Cancellation fee ng %')) then
    if new.tax_amt > 0 then
      perform public.wallet_add(new.tech_id, 'adjust', -new.tax_amt, '8% tax (Service Receipt) · ' || new.code, new.id, null);
    end if;
    for r in select id, code, tech_id, cancel_fee from public.bookings where cancel_paid_by = new.id and cancel_fee > 0 loop
      perform public.wallet_add(new.tech_id, 'adjust', -r.cancel_fee, 'Cancellation fee ng ' || r.code || ' (kinolekta mo sa customer) · ' || new.code, new.id, null);
      perform public.wallet_add(r.tech_id, 'bonus', r.cancel_fee, 'Cancellation fee: kinansela ng customer ang ' || r.code, r.id, null);
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists bookings_settle_zcf on public.bookings;
create trigger bookings_settle_zcf after update on public.bookings for each row execute function public.cf_booking_after();

-- #26 Humiling o bawiin ang Service Receipt habang hindi pa tapos ang booking.
create or replace function public.set_receipt(bid bigint, want boolean)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = bid;
  if b.id is null or b.customer_id <> auth.uid() then raise exception 'Hindi mo booking ito'; end if;
  if b.status not in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na') then
    raise exception 'Tapos o sarado na ang booking na ito';
  end if;
  perform set_config('coolfix.receipt', '1', true);
  update public.bookings set want_receipt = coalesce(want, false) where id = bid;
  perform set_config('coolfix.receipt', '', true);
end $$;
revoke all on function public.set_receipt(bigint, boolean) from public, anon;
grant execute on function public.set_receipt(bigint, boolean) to authenticated;

-- #19 Palitan ang petsa at oras ng booking.
create or replace function public.resched_booking(bid bigint, at timestamptz)
returns public.bookings language plpgsql security definer set search_path = public as $$
declare b public.bookings; h integer;
begin
  select * into b from public.bookings where id = bid;
  if b.id is null or b.customer_id <> auth.uid() then raise exception 'Hindi mo booking ito'; end if;
  if b.status not in ('Bago', 'Tinanggap') then
    raise exception 'Hindi na mapapalitan ang schedule. Papunta na o tapos na ang technician';
  end if;
  if at is null or at < now() + interval '30 minutes' then raise exception 'Pumili ng oras na hindi bababa sa 30 minuto mula ngayon'; end if;
  if at > now() + interval '31 days' then raise exception 'Hanggang 30 araw lang ang advance booking'; end if;
  h := extract(hour from at at time zone 'Asia/Manila');
  if h < 6 or h >= 17 then raise exception 'Pumili ng oras mula 6 AM hanggang 5 PM'; end if;
  perform pg_advisory_xact_lock(hashtext(b.tech_id::text));
  if exists (select 1 from public.bookings x
             where x.tech_id = b.tech_id and x.id <> b.id and x.sched_at is not null
               and x.status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na')
               and abs(extract(epoch from (x.sched_at - at))) < 7200) then
    raise exception 'May ibang booking na ang technician sa oras na ito. Pumili ng ibang oras';
  end if;
  perform set_config('coolfix.sched', '1', true);
  update public.bookings set sched_at = at where id = bid returning * into b;
  perform set_config('coolfix.sched', '', true);
  begin
    perform public.cf_push(b.tech_id, 'Pinalitan ang schedule ng ' || b.code,
      coalesce(b.cust_name, 'Customer') || ': ' || to_char(at at time zone 'Asia/Manila', 'Mon DD, HH12:MI AM'), './', 'resched');
  exception when others then null;
  end;
  return b;
end $$;
revoke all on function public.resched_booking(bigint, timestamptz) from public, anon;
grant execute on function public.resched_booking(bigint, timestamptz) to authenticated;
