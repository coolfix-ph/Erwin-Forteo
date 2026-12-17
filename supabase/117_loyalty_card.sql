-- CoolFix 117: Digital loyalty card ng customer.
-- Bawat natapos (Natapos) na booking = 1 stamp, awtomatiko at isang beses lang bawat booking.
-- Pagdating ng ika-20 stamp: may reward ang customer, libreng aircon cleaning O libreng minor repair (siya ang pipili).
-- Pagka-claim, nagiging credit ito na awtomatikong ibabawas sa susunod niyang booking (walang promo code),
-- at sagot ito ng CoolFix (ibinabalik sa wallet ng technician pagka-Natapos, gaya ng ibang credit).
-- Pagkatapos ng ika-20, bagong card na ulit (stamp 1 ng card #2, atbp.).
-- Walang stamp ang warranty booking at ang booking na ginamitan ng loyalty reward.
-- Nagsisimula ang bilang sa mga booking na matatapos pagkatapos patakbuhin ito. Ligtas patakbuhin ulit.
-- Kailangan muna ang 017_engagement.sql (credits, cf_push) at 006_wallet.sql (cf_num).

insert into public.settings (key, value) values
  ('loyalty_clean_amt', '1300'::jsonb),    -- halaga ng "libreng aircon cleaning" (Split 1.0 HP sa rate guide)
  ('loyalty_repair_amt', '1100'::jsonb)    -- halaga ng "libreng minor repair" (labor, walang pinalitang parts)
on conflict (key) do nothing;

create table if not exists public.loyalty_stamps (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  booking_id bigint not null unique references public.bookings(id) on delete cascade,
  code text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists loyalty_stamps_cust on public.loyalty_stamps (customer_id, created_at);

create table if not exists public.loyalty_rewards (
  id bigint generated always as identity primary key,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  card_no integer not null check (card_no >= 1),
  status text not null default 'handa' check (status in ('handa', 'nakuha')),
  kind text check (kind in ('cleaning', 'repair')),
  amt integer,
  credit_id bigint references public.credits(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (customer_id, card_no)
);

alter table public.loyalty_stamps enable row level security;
alter table public.loyalty_rewards enable row level security;
drop policy if exists "loyalty stamps read" on public.loyalty_stamps;
create policy "loyalty stamps read" on public.loyalty_stamps for select to authenticated using (customer_id = auth.uid() or public.is_admin());
drop policy if exists "loyalty rewards read" on public.loyalty_rewards;
create policy "loyalty rewards read" on public.loyalty_rewards for select to authenticated using (customer_id = auth.uid() or public.is_admin());
-- Walang insert/update policy: trigger at loyalty_claim() lang ang nagsusulat.
revoke all on public.loyalty_stamps, public.loyalty_rewards from anon, authenticated;
grant select on public.loyalty_stamps, public.loyalty_rewards to authenticated;

-- Stamp kapag naging Natapos ang booking.
create or replace function public.loyalty_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; sid bigint; goal constant integer := 20;
begin
  if new.status <> 'Natapos' or old.status is not distinct from 'Natapos' then return new; end if;
  if new.warranty_of is not null or new.customer_id is null then return new; end if;
  if not exists (select 1 from public.profiles where id = new.customer_id and role = 'customer') then return new; end if;
  -- Ang libreng booking (ginamitan ng loyalty reward) ay walang stamp.
  if exists (select 1 from public.loyalty_rewards r join public.credits c on c.id = r.credit_id where c.booking_id = new.id) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('loyalty:' || new.customer_id::text));
  insert into public.loyalty_stamps (customer_id, booking_id, code) values (new.customer_id, new.id, coalesce(new.code, ''))
  on conflict (booking_id) do nothing returning id into sid;
  if sid is null then return new; end if;
  select count(*) into n from public.loyalty_stamps where customer_id = new.customer_id;
  if n % goal = 0 then
    insert into public.loyalty_rewards (customer_id, card_no) values (new.customer_id, n / goal) on conflict do nothing;
    perform public.cf_push(new.customer_id, 'Kumpleto na ang loyalty card mo! 🎉',
      'May libreng aircon cleaning o minor repair ka. Buksan ang Loyalty card para pumili.', './#ly', 'ly', 'ly-r-' || new.customer_id || '-' || (n / goal));
  else
    perform public.cf_push(new.customer_id, 'May bagong stamp ka: ' || (n % goal) || '/' || goal,
      (goal - n % goal) || ' na lang para sa libreng cleaning o minor repair.', './#ly', 'ly', 'ly-s-' || new.id);
  end if;
  return new;
end $$;
revoke execute on function public.loyalty_stamp() from public, anon, authenticated;
drop trigger if exists bookings_zz_loyalty on public.bookings;
create trigger bookings_zz_loyalty after update of status on public.bookings
  for each row execute function public.loyalty_stamp();

-- Customer: piliin ang reward. Nagiging credit para sa susunod na booking.
create or replace function public.loyalty_claim(p_id bigint, p_kind text) returns integer
language plpgsql security definer set search_path = public as $$
declare r public.loyalty_rewards; a integer; cid bigint;
begin
  if p_kind not in ('cleaning', 'repair') then raise exception 'Pumili: libreng cleaning o libreng minor repair'; end if;
  select * into r from public.loyalty_rewards where id = p_id for update;
  if r.id is null or r.customer_id is distinct from auth.uid() then raise exception 'Walang ganitong reward'; end if;
  if r.status <> 'handa' then raise exception 'Na-claim mo na ang reward na ito'; end if;
  a := greatest(1, round(public.cf_num(case when p_kind = 'cleaning' then 'loyalty_clean_amt' else 'loyalty_repair_amt' end,
                                       case when p_kind = 'cleaning' then 1300 else 1100 end)))::integer;
  insert into public.credits (user_id, amt, note)
  values (r.customer_id, a, 'Loyalty card #' || r.card_no || ': ' || case when p_kind = 'cleaning' then 'Libreng aircon cleaning' else 'Libreng minor repair' end)
  returning id into cid;
  update public.loyalty_rewards set status = 'nakuha', kind = p_kind, amt = a, credit_id = cid, claimed_at = now() where id = r.id;
  return a;
end $$;
revoke execute on function public.loyalty_claim(bigint, text) from public, anon;
grant execute on function public.loyalty_claim(bigint, text) to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.loyalty_stamps; exception when others then null; end;
  begin alter publication supabase_realtime add table public.loyalty_rewards; exception when others then null; end;
end $$;
