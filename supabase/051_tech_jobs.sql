-- 051: Mga dagdag sa trabaho ng technician (revision #11, #18, #22, #23).
-- Patakbuhin pagkatapos ng 050. Ligtas patakbuhin ulit.
--
--  #22 Parts fee: inilalagay ng technician ang halaga ng parts/materyales na binili niya. Kasama ito sa
--      babayaran ng customer at sa resibo, pero HINDI kinukunan ng commission (sa labor lang ang 20%).
--  #18 2nd booking (queue): habang may ginagawa, pwedeng tanggapin ng technician ang susunod na booking
--      at itakda ang oras kung kailan siya available.
--  #23 Na-pindot nang mali ang "Tapos na": pwedeng ibalik sa "Dumating na" (sa loob ng 3 oras,
--      hangga't hindi pa nare-rate ng customer). Itinatama ang commission kapag tinapos ulit.
--  #11 Pwedeng i-cancel ng technician ang booking na natanggap na niya (may dahilan), bago dumating.
--
-- Shared na flag para sa ibang RPC: set_config('coolfix.sched','1',true) = pwedeng palitan ang sched_at
-- (ginagamit din ng resched ng customer, 056).

alter table public.bookings add column if not exists parts_amt integer not null default 0;
alter table public.bookings add column if not exists parts_note text not null default '';
alter table public.bookings add column if not exists tech_cancel_note text not null default '';
alter table public.bookings add column if not exists undo_n smallint not null default 0;
alter table public.bookings drop constraint if exists bookings_parts_ok;
alter table public.bookings add constraint bookings_parts_ok check (parts_amt between 0 and 500000 and char_length(parts_note) <= 300 and char_length(tech_cancel_note) <= 300);

-- Pansamantalang "system mode" sa loob ng RPC na nasuri na kung sino ang tumatawag: auth.uid() = null
-- hanggang matapos ang transaction, kaya hindi na haharangin ng lock_booking/money_booking ang hakbang.
create or replace function public.cf_sys() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
revoke execute on function public.cf_sys() from public, anon, authenticated;

-- guard_booking: kapareho ng dati, maliban sa sched_at na pwedeng palitan kapag naka-set ang coolfix.sched.
create or replace function public.guard_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare ed boolean := coalesce(current_setting('coolfix.edit', true), '') = '1';
        sc boolean := coalesce(current_setting('coolfix.sched', true), '') = '1';
begin
  if public.is_admin() then new.updated_at := now(); return new; end if;
  if new.customer_id <> old.customer_id or new.tech_id <> old.tech_id
     or (not ed and (new.amt <> old.amt or new.svc <> old.svc))
     or new.booking_fee <> old.booking_fee
     or (not sc and new.sched_at is distinct from old.sched_at) then
    raise exception 'Bawal baguhin ang detalye ng booking';
  end if;
  if auth.uid() = old.tech_id then
    if not (new.status in ('Tinanggap','Papunta na','Dumating na','Natapos','Tinanggihan')) then
      raise exception 'Bawal ang status na ito';
    end if;
  elsif auth.uid() = old.customer_id then
    if new.status <> old.status and not (new.status = 'Kinansela' and old.status in ('Bago','Tinanggap','Papunta na')) then
      raise exception 'Pwede lang i-cancel ang booking bago dumating ang technician';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- #22 Parts: hindi pwedeng galawin nang direkta (RPC lang). Pagka-Natapos, idinadagdag sa final_amt.
-- Tumatakbo pagkatapos ng bookings_money (alphabetical) at bago ang bookings_money_ztax ng 056.
create or replace function public.parts_booking() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() and coalesce(current_setting('coolfix.rpc', true), '') <> '1'
     and (new.parts_amt is distinct from old.parts_amt or new.parts_note is distinct from old.parts_note
          or new.tech_cancel_note is distinct from old.tech_cancel_note or new.undo_n is distinct from old.undo_n) then
    raise exception 'Bawal baguhin ang bayad ng booking';
  end if;
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' then
    new.final_amt := coalesce(new.final_amt, new.amt + new.extra_amt) + coalesce(new.parts_amt, 0);
  end if;
  return new;
end $$;
drop trigger if exists bookings_money_parts on public.bookings;
create trigger bookings_money_parts before update on public.bookings
  for each row execute function public.parts_booking();

-- Commission sa labor lang: tumatakbo pagkatapos ng bookings_site (na nagkukuwenta ng commission mula sa final_amt).
create or replace function public.parts_commission() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' and coalesce(new.parts_amt, 0) > 0 then
    new.commission := greatest(0, round((new.final_amt - new.parts_amt - coalesce(new.pmo_fee, 0)) * new.rate / 100.0));
  end if;
  return new;
end $$;
drop trigger if exists bookings_site_zparts on public.bookings;
create trigger bookings_site_zparts before update on public.bookings
  for each row execute function public.parts_commission();

-- Ilagay o palitan ang parts fee (habang aktibo ang booking).
create or replace function public.tech_set_parts(bid bigint, amount integer, why text default '')
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or b.tech_id is distinct from auth.uid() then raise exception 'Walang ganitong booking'; end if;
  if b.status not in ('Tinanggap', 'Papunta na', 'Dumating na') then raise exception 'Hindi na pwedeng baguhin ang parts ng booking na ito'; end if;
  if amount is null or amount < 0 or amount > 500000 then raise exception 'Maglagay ng tamang halaga'; end if;
  if amount > 0 and char_length(btrim(coalesce(why, ''))) < 3 then raise exception 'Ilagay kung anong parts o materyales'; end if;
  perform set_config('coolfix.rpc', '1', true);
  update public.bookings set parts_amt = amount, parts_note = case when amount > 0 then left(btrim(why), 300) else '' end where id = bid;
  if amount > 0 then
    perform public.cf_push(b.customer_id, 'Parts / materyales: ₱' || to_char(amount, 'FM999,999,990'),
      left(btrim(why), 120) || ' · Kasama ito sa babayaran mo. Tingnan sa app.', './#b=' || bid, 'p' || bid);
  end if;
end $$;
grant execute on function public.tech_set_parts(bigint, integer, text) to authenticated;

-- #18 Tanggapin bilang susunod na booking at itakda ang oras.
create or replace function public.tech_queue_booking(bid bigint, at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; me uuid := auth.uid();
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or b.tech_id is distinct from me then raise exception 'Walang ganitong booking'; end if;
  if b.status <> 'Bago' then raise exception 'Natanggap o sarado na ang booking na ito'; end if;
  if at is null or at < now() + interval '10 minutes' or at > now() + interval '14 days' then
    raise exception 'Pumili ng oras mula 10 minuto hanggang 14 na araw mula ngayon';
  end if;
  if exists (select 1 from public.profiles where id = me and acct_status <> 'active') then raise exception 'Naka-pause o naka-ban ang account mo'; end if;
  if b.warranty_of is null and public.remit_owed(me) > 0 then
    raise exception 'May hindi pa nare-remit na commission (₱%). Mag-remit muna sa CoolFix', public.remit_owed(me);
  end if;
  perform pg_advisory_xact_lock(hashtext(me::text));
  if exists (select 1 from public.bookings x where x.tech_id = me and x.id <> bid and x.sched_at is not null
             and x.status in ('Bago','Tinanggap','Papunta na','Dumating na')
             and abs(extract(epoch from (x.sched_at - at))) < 3600) then
    raise exception 'May ibang booking ka sa oras na iyon. Pumili ng ibang oras';
  end if;
  perform set_config('coolfix.sched', '1', true);
  perform public.cf_sys();
  update public.bookings set status = 'Tinanggap', sched_at = at where id = bid;
end $$;
grant execute on function public.tech_queue_booking(bigint, timestamptz) to authenticated;

-- #23 Ibalik sa "Dumating na" ang trabahong napindot na Tapos.
create or replace function public.tech_undo_done(bid bigint)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or b.tech_id is distinct from auth.uid() then raise exception 'Walang ganitong booking'; end if;
  if b.status <> 'Natapos' then raise exception 'Hindi pa tapos ang booking na ito'; end if;
  if b.rating is not null then raise exception 'Na-rate na ng customer ang trabaho. Kontakin ang CoolFix para maitama'; end if;
  if b.done_at < now() - interval '3 hours' then raise exception 'Lampas 3 oras na mula nang matapos. Kontakin ang CoolFix para maitama'; end if;
  if b.undo_n >= 3 then raise exception 'Naibalik mo na ito nang 3 beses. Kontakin ang CoolFix'; end if;
  perform set_config('coolfix.rpc', '1', true);
  perform public.cf_sys();
  -- Nananatili ang commission sa wallet; itinatama ito ng bookings_zz_recomm pagka-Natapos ulit.
  update public.bookings set status = 'Dumating na', final_amt = null, commission = null, done_at = null,
    warranty_until = null, undo_n = undo_n + 1 where id = bid;
  perform public.cf_push(b.customer_id, 'Hindi pa tapos ang trabaho', 'Ibinalik ni ' || public.cf_first(b.tech_name) || ' sa "ginagawa" ang ' || b.code || '. Huwag munang magbayad hangga''t hindi tapos.', './#b=' || bid, 'b' || bid);
end $$;
grant execute on function public.tech_undo_done(bigint) to authenticated;

-- Pagkatapos ng muling pag-Natapos: itama ang commission sa wallet kung nagbago (hal. may dagdag na parts o gawa).
create or replace function public.recommission_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare have integer; n integer;
begin
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' and new.undo_n > 0 and new.pay_method = 'cash' then
    select count(*), coalesce(sum(amt), 0) into n, have from public.wallet_tx
     where booking_id = new.id and (kind = 'commission' or (kind = 'adjust' and note like 'Commission adjustment%'));
    if n > 0 and have <> -coalesce(new.commission, 0) then
      perform public.wallet_add(new.tech_id, 'adjust', -coalesce(new.commission, 0) - have,
        'Commission adjustment (in-edit ang tapos na trabaho) · ' || new.code, new.id, null);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists bookings_zz_recomm on public.bookings;
create trigger bookings_zz_recomm after update on public.bookings
  for each row execute function public.recommission_booking();

-- #11 I-cancel ng technician ang booking (bago dumating), may dahilan na makikita ng customer.
create or replace function public.tech_cancel_booking(bid bigint, why text)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or b.tech_id is distinct from auth.uid() then raise exception 'Walang ganitong booking'; end if;
  if b.status not in ('Bago', 'Tinanggap', 'Papunta na') then raise exception 'Hindi na pwedeng i-cancel ang booking na ito'; end if;
  if char_length(btrim(coalesce(why, ''))) < 3 then raise exception 'Ilagay ang dahilan'; end if;
  perform set_config('coolfix.rpc', '1', true);
  perform public.cf_sys();
  update public.bookings set status = 'Tinanggihan', tech_cancel_note = left(btrim(why), 300) where id = bid;
end $$;
grant execute on function public.tech_cancel_booking(bigint, text) to authenticated;
