-- CoolFix 092: Reset ng wallet ng isang technician + ayos sa cashbond list
--  1. Admin → Wallet: i-reset sa ₱0 ang wallet ng isang technician. Naka-log sa "Mga galaw ng wallet"
--     (kind = 'reset', kasama kung sinong admin) at pwedeng i-undo.
--  2. Ayos sa error na "permission denied for table cashbonds": walang SELECT grant ang table,
--     kaya hindi lumalabas ang listahan ng cashbond. Ang RLS pa rin ang nagbabantay (sariling
--     cashbond lang ng technician, lahat para sa admin).
-- Patakbuhin nang buo sa Supabase SQL Editor. Ligtas itong patakbuhin ulit.

-- ===== 1. Reset ng wallet =====
alter table public.wallet_tx drop constraint if exists wallet_tx_kind_check;
alter table public.wallet_tx add constraint wallet_tx_kind_check
  check (kind in ('topup', 'commission', 'booking_fee', 'bonus', 'adjust', 'promo', 'reset'));
-- Para sa Undo: tinuturo ng undo kung aling reset ang ibinalik. Isang beses lang pwedeng i-undo.
alter table public.wallet_tx add column if not exists undo_of bigint;
create unique index if not exists wallet_tx_undo_once on public.wallet_tx (undo_of) where undo_of is not null;

-- I-reset sa ₱0 ang wallet ng technician. Ibinabalik ang ID ng reset (para sa Undo).
-- Hindi binubura ang history: may bagong linya na "Reset sa ₱0" na katumbas ng dating balance.
create or replace function public.admin_wallet_reset(t uuid, why text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare b integer; n text; x bigint;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng mag-reset ng wallet'; end if;
  if not exists (select 1 from public.profiles where id = t and role = 'technician') then raise exception 'Hindi technician ito'; end if;
  insert into public.wallets (tech_id) values (t) on conflict (tech_id) do nothing;
  select balance into b from public.wallets where tech_id = t for update;
  if coalesce(b, 0) = 0 then raise exception 'Zero na ang wallet ng technician na ito'; end if;
  n := 'Reset sa ₱0 ng CoolFix admin (dating balance ₱' || b || ')';
  if coalesce(trim(why), '') <> '' then n := n || ' · ' || left(trim(why), 150); end if;
  perform public.wallet_add(t, 'reset', -b, n, null, null);
  select max(id) into x from public.wallet_tx where tech_id = t and kind = 'reset';
  return x;
end $$;
revoke execute on function public.admin_wallet_reset(uuid, text) from public, anon;
grant execute on function public.admin_wallet_reset(uuid, text) to authenticated;

-- Undo ng reset: ibabalik ang halagang tinanggal ng reset (hindi gagalawin ang mga galaw pagkatapos nito).
-- Ang pinakahuling reset lang ng technician ang pwedeng i-undo, at isang beses lang.
create or replace function public.admin_wallet_reset_undo(rid bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare r public.wallet_tx; bal integer;
begin
  if not public.is_admin() then raise exception 'Admin lang ang pwedeng mag-undo ng reset'; end if;
  select * into r from public.wallet_tx where id = rid and kind = 'reset' and undo_of is null;
  if r.id is null then raise exception 'Walang ganitong reset'; end if;
  perform 1 from public.wallets where tech_id = r.tech_id for update;
  if exists (select 1 from public.wallet_tx where undo_of = rid) then raise exception 'Na-undo na ang reset na ito'; end if;
  if exists (select 1 from public.wallet_tx where tech_id = r.tech_id and kind = 'reset' and undo_of is null and id > rid) then
    raise exception 'May mas bagong reset na. Ang pinakahuling reset lang ang pwedeng i-undo';
  end if;
  bal := public.wallet_add(r.tech_id, 'reset', -r.amt, 'Undo ng reset (ibinalik ang ₱' || abs(r.amt) || ')', null, null);
  update public.wallet_tx set undo_of = rid
   where id = (select max(id) from public.wallet_tx where tech_id = r.tech_id and kind = 'reset');
  return bal;
end $$;
revoke execute on function public.admin_wallet_reset_undo(bigint) from public, anon;
grant execute on function public.admin_wallet_reset_undo(bigint) to authenticated;

-- ===== 2. Cashbond list =====
grant select on table public.cashbonds to authenticated;
revoke truncate, trigger, references on table public.cashbonds from anon, authenticated;

-- Check (dapat true ang dalawa):
select has_table_privilege('authenticated', 'public.cashbonds', 'select') as cashbond_list_ok,
       exists (select 1 from pg_proc where proname = 'admin_wallet_reset') as wallet_reset_ok;
