-- CoolFix 118: Bagong rules ng loyalty reward (kasunod ng 117_loyalty_card.sql).
-- Hindi na kina-claim bilang credit. Ginagamit ang reward sa mismong booking (may checkbox sa booking):
--   * LIBRE ang isang REGULAR na cleaning (hal. window o split general cleaning) o isang MINOR na repair.
--   * Kapag MABIGAT ang ipapagawa (hal. pull down cleaning, floor standing/cassette, deep cleaning,
--     re-process, compressor, o lampas sa limit ng presyo), 50% OFF ang isang unit nito.
-- Mabigat kapag: lampas ang presyo ng isang unit sa limit (loyalty_clean_max / loyalty_repair_max),
-- o may salita sa pangalan na nasa loyalty_heavy_words. Hindi sakop ang add-on (ladder, hazard pay).
-- Sagot ng CoolFix ang discount (ibinabalik sa wallet ng technician pagka-Natapos, gaya ng promo ng admin).
-- Kapag Kinansela o Tinanggihan ang booking, babalik ang reward. Ligtas patakbuhin ulit.

insert into public.settings (key, value) values
  ('loyalty_clean_max', '2200'::jsonb),    -- regular cleaning: hanggang ₱2,200 ang isang unit
  ('loyalty_repair_max', '1500'::jsonb),   -- minor repair: hanggang ₱1,500 ang isang unit
  ('loyalty_heavy_pct', '50'::jsonb),      -- discount sa mabigat na trabaho
  ('loyalty_heavy_words', '["pull down", "pull-down", "deep cleaning", "re-process", "reprocess", "compressor"]'::jsonb)
on conflict (key) do nothing;
delete from public.settings where key in ('loyalty_clean_amt', 'loyalty_repair_amt');

alter table public.bookings add column if not exists loyalty_id bigint;
alter table public.loyalty_rewards add column if not exists booking_id bigint;
alter table public.loyalty_rewards add column if not exists heavy boolean not null default false;
alter table public.loyalty_rewards add column if not exists line text not null default '';
alter table public.loyalty_rewards drop constraint if exists loyalty_rewards_status_check;
alter table public.loyalty_rewards add constraint loyalty_rewards_status_check check (status in ('handa', 'ginamit', 'nakuha'));
create unique index if not exists loyalty_rewards_booking on public.loyalty_rewards (booking_id) where booking_id is not null;

-- Wala nang claim bilang credit.
drop function if exists public.loyalty_claim(bigint, text);

-- Uri ng serbisyo para sa reward: 'cleaning', 'repair' o null (hindi sakop, hal. installation o add-on).
create or replace function public.loyalty_kind(c text, n text) returns text
language sql immutable set search_path = public as $$
  select case
    when coalesce(n, '') ~* '(ladder|hazz?ard|pull-out / home service|service fee)' then null
    when coalesce(c, '') ~* 'cleaning' or coalesce(n, '') ~* 'cleaning' then 'cleaning'
    when coalesce(c, '') ~* 'repair' or coalesce(n, '') ~* '(repair|replacement|check-up|diagnos|troubleshoot)' then 'repair'
  end
$$;

-- Presyo ng isang unit ng serbisyo, ayon sa catalog (Probinsya kung prov) at rate ng company kung meron.
create or replace function public.loyalty_unit(it jsonb, c text, n text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare cat jsonb; sv jsonb; co uuid; price numeric;
begin
  cat := coalesce(case when it->>'rg' = 'prov' then (select value from public.settings where key = 'catalog_prov') end,
                  (select value from public.settings where key = 'catalog'), '[]'::jsonb);
  select s into sv from jsonb_array_elements(cat) e, jsonb_array_elements(e->'g') g, jsonb_array_elements(g->1) s
   where e->>'k' = c and s->>0 = n and jsonb_typeof(s->1) = 'number' limit 1;
  if sv is null or coalesce(sv->>2, '') = 'kg' then return null; end if;
  price := (sv->>1)::numeric;
  co := case when coalesce(it->>'co', '') ~ '^[0-9a-fA-F-]{36}$' then (it->>'co')::uuid end;
  if co is not null then price := coalesce(public.cf_co_rate(co, c, n), price); end if;
  return price;
end $$;

-- Pinakamagandang reward para sa cart: libre ang regular/minor, 50% sa mabigat. Isang unit lang.
create or replace function public.loyalty_quote(it jsonb, out d integer, out kind text, out heavy boolean, out line text)
language plpgsql stable security definer set search_path = public as $$
declare x jsonb; k text; p numeric; hv boolean; v integer;
  cmax numeric := public.cf_num('loyalty_clean_max', 2200); rmax numeric := public.cf_num('loyalty_repair_max', 1500);
  pct numeric := least(100, greatest(0, public.cf_num('loyalty_heavy_pct', 50)));
  words jsonb := coalesce((select value from public.settings where key = 'loyalty_heavy_words'), '[]'::jsonb);
begin
  d := 0; kind := null; heavy := false; line := '';
  if jsonb_typeof(it->'cart') is distinct from 'array' then return; end if;
  for x in select * from jsonb_array_elements(it->'cart') loop
    k := public.loyalty_kind(x->>'c', x->>'n');
    continue when k is null;
    p := public.loyalty_unit(it, x->>'c', x->>'n');
    continue when p is null or p <= 0;
    hv := p > case when k = 'cleaning' then cmax else rmax end
       or exists (select 1 from jsonb_array_elements_text(words) w
                  where length(trim(w)) > 1 and position(lower(trim(w)) in lower((x->>'c') || ' ' || (x->>'n'))) > 0);
    v := case when hv then round(p * pct / 100.0) else round(p) end::integer;
    if v > d then d := v; kind := k; heavy := hv; line := x->>'n'; end if;
  end loop;
end $$;
revoke execute on function public.loyalty_unit(jsonb, text, text), public.loyalty_quote(jsonb) from public, anon, authenticated;

-- Bagong booking na may loyalty_id: huling before-insert trigger (pagkatapos ng presyo ng company at Probinsya).
create or replace function public.loyalty_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.loyalty_rewards; q record;
begin
  if new.loyalty_id is null then return new; end if;
  select * into r from public.loyalty_rewards where id = new.loyalty_id for update;
  if r.id is null or r.customer_id is distinct from new.customer_id then raise exception 'Walang ganitong loyalty reward'; end if;
  if r.status <> 'handa' then raise exception 'Nagamit mo na ang loyalty reward na ito'; end if;
  if new.warranty_of is not null or new.quote_id is not null then
    raise exception 'Hindi magagamit ang loyalty reward sa warranty o quotation na booking';
  end if;
  if coalesce(new.promo, '') not in ('', 'CREDIT') then
    raise exception 'Hindi puwedeng sabay ang promo code at loyalty reward. Pumili ng isa';
  end if;
  if new.promo = 'CREDIT' then   -- hindi muna gagamitin ang credit; maiiwan para sa susunod
    update public.credits set booking_id = null where booking_id = new.id;
  end if;
  select * into q from public.loyalty_quote(new.items);
  if coalesce(q.d, 0) <= 0 then
    raise exception 'Para sa cleaning o repair lang ang loyalty reward. Magdagdag ng cleaning o repair sa booking';
  end if;
  new.promo := 'LOYALTY';
  new.discount := least(q.d, new.amt);
  update public.loyalty_rewards set status = 'ginamit', booking_id = new.id, kind = q.kind, heavy = q.heavy,
         amt = least(q.d, new.amt), line = left(coalesce(q.line, ''), 200), claimed_at = now()
   where id = r.id;
  return new;
end $$;
drop trigger if exists bookings_zzz_loyalty on public.bookings;
create trigger bookings_zzz_loyalty before insert on public.bookings
  for each row execute function public.loyalty_booking_ins();

-- Hindi na mababago ang loyalty_id pagkatapos mag-book.
create or replace function public.loyalty_booking_upd() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.loyalty_id := old.loyalty_id;
  return new;
end $$;
drop trigger if exists bookings_zzz_loyalty_lock on public.bookings;
create trigger bookings_zzz_loyalty_lock before update on public.bookings
  for each row execute function public.loyalty_booking_upd();

-- Kinansela o Tinanggihan: ibalik ang reward.
create or replace function public.loyalty_booking_back() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.loyalty_id is not null and new.status in ('Kinansela', 'Tinanggihan') and old.status is distinct from new.status then
    update public.loyalty_rewards set status = 'handa', booking_id = null, kind = null, heavy = false, amt = null, line = '', claimed_at = null
     where id = new.loyalty_id and booking_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists bookings_zz_loyalty_back on public.bookings;
create trigger bookings_zz_loyalty_back after update of status on public.bookings
  for each row execute function public.loyalty_booking_back();

-- Stamp: walang stamp ang booking na ginamitan ng loyalty reward (bukod sa warranty).
create or replace function public.loyalty_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; sid bigint; goal constant integer := 20;
begin
  if new.status <> 'Natapos' or old.status is not distinct from 'Natapos' then return new; end if;
  if new.warranty_of is not null or new.loyalty_id is not null or new.customer_id is null then return new; end if;
  if not exists (select 1 from public.profiles where id = new.customer_id and role = 'customer') then return new; end if;
  perform pg_advisory_xact_lock(hashtext('loyalty:' || new.customer_id::text));
  insert into public.loyalty_stamps (customer_id, booking_id, code) values (new.customer_id, new.id, coalesce(new.code, ''))
  on conflict (booking_id) do nothing returning id into sid;
  if sid is null then return new; end if;
  select count(*) into n from public.loyalty_stamps where customer_id = new.customer_id;
  if n % goal = 0 then
    insert into public.loyalty_rewards (customer_id, card_no) values (new.customer_id, n / goal) on conflict do nothing;
    perform public.cf_push(new.customer_id, 'Kumpleto na ang loyalty card mo! 🎉',
      'Libreng regular cleaning o minor repair sa susunod mong booking (50% off kung mabigat ang ipapagawa).', './#ly', 'ly', 'ly-r-' || new.customer_id || '-' || (n / goal));
  else
    perform public.cf_push(new.customer_id, 'May bagong stamp ka: ' || (n % goal) || '/' || goal,
      (goal - n % goal) || ' na lang para sa libreng cleaning o minor repair.', './#ly', 'ly', 'ly-s-' || new.id);
  end if;
  return new;
end $$;
revoke execute on function public.loyalty_booking_ins(), public.loyalty_booking_upd(), public.loyalty_booking_back(), public.loyalty_stamp() from public, anon, authenticated;
