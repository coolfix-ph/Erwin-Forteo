-- 024: Quotation bago tanggapin ang booking, at bawas o tawad (custom na presyo) mula sa technician.
-- Patakbuhin sa Supabase SQL Editor pagkatapos ng 023. Ligtas itong patakbuhin ulit.
--
-- 1) Pwede nang magpadala ng quote ang technician habang "Bago" pa ang booking (bago tanggapin),
--    at habang "Tinanggap" o "Papunta na", hindi lang pagdating sa customer.
-- 2) Pwedeng negatibo ang quote: bawas o tawad para sa customer. Kapag inaprubahan ng customer,
--    ibabawas ito sa extra_amt (kaya bababa ang final_amt at ang commission).

alter table public.bookings drop constraint if exists bookings_extra_check;
alter table public.bookings add constraint bookings_extra_check
  check (coalesce(amt, 0) + extra_amt >= 0 and (q_amt is null or q_amt <> 0));

-- Technician: magpadala ng quote (dagdag na singil o bawas/tawad).
create or replace function public.send_quote(bid bigint, amount integer, why text) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or b.tech_id is distinct from auth.uid() then raise exception 'Hindi mo booking ito'; end if;
  if b.status not in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na') then raise exception 'Hindi na pwedeng mag-quote sa booking na ito'; end if;
  if b.q_status = 'hinihintay' then raise exception 'May quote ka pang hinihintay ang sagot'; end if;
  if amount is null or amount = 0 or amount > 200000 then raise exception 'Maglagay ng tamang halaga'; end if;
  if amount < 0 and coalesce(b.amt, 0) + b.extra_amt + amount < greatest(b.discount, 1) then
    raise exception 'Masyadong malaki ang bawas'; end if;
  if char_length(coalesce(trim(why), '')) < 3 then raise exception 'Ilagay kung para saan ang quote'; end if;
  perform set_config('coolfix.rpc', '1', true);
  update public.bookings set q_amt = amount, q_note = left(trim(why), 300), q_status = 'hinihintay', q_at = now() where id = bid;
  perform set_config('coolfix.rpc', '', true);
end $$;

-- Pagkatapos ng booking: notification, discount na ibinabalik sa technician, referral reward, at pagbalik ng credit kapag kinansela.
create or replace function public.after_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare u text := './#b=' || new.id; ref public.referrals; amt integer; nm text := public.cf_first(new.cust_name); tn text := public.cf_first(new.tech_name);
begin
  if tg_op = 'INSERT' then
    perform public.cf_push(new.tech_id,
      case when new.warranty_of is not null then 'Warranty: babalikan ka ni ' || nm
           when new.plan_id is not null then 'Paulit-ulit na cleaning ni ' || nm
           else 'Bagong booking mula kay ' || nm end,
      new.svc || ' · ' || public.cf_when(new.sched_at), u, 'b' || new.id);
    return null;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'Tinanggap' then perform public.cf_push(new.customer_id, 'Tinanggap ni ' || tn || ' ang booking mo', public.cf_when(new.sched_at) || ' · ' || new.svc, u, 'b' || new.id);
    elsif new.status = 'Papunta na' then perform public.cf_push(new.customer_id, 'Papunta na si ' || tn || '!', 'Buksan ang app para makita kung nasaan na siya.', u, 'b' || new.id);
    elsif new.status = 'Dumating na' then perform public.cf_push(new.customer_id, 'Dumating na si ' || tn, new.svc, u, 'b' || new.id);
    elsif new.status = 'Natapos' then perform public.cf_push(new.customer_id, 'Tapos na ang trabaho ni ' || tn, 'Babayaran: ₱' || to_char(new.final_amt + new.booking_fee - new.discount, 'FM999,999,990') || '. I-rate ang serbisyo sa app.', u, 'b' || new.id);
    elsif new.status = 'Tinanggihan' then perform public.cf_push(new.customer_id, 'Hindi available si ' || tn, 'Pumili ng ibang technician sa app.', u, 'b' || new.id);
    elsif new.status = 'Kinansela' then perform public.cf_push(new.tech_id, 'Kinansela ni ' || nm || ' ang booking', new.svc, u, 'b' || new.id);
    end if;
    if new.status in ('Kinansela', 'Tinanggihan') then
      update public.credits set booking_id = null where booking_id = new.id;
    end if;
    if new.status = 'Natapos' then
      if new.discount > 0 and not exists (select 1 from public.wallet_tx where booking_id = new.id and kind = 'promo') then
        perform public.wallet_add(new.tech_id, 'promo', new.discount,
          'Discount na sagot ng CoolFix (' || case when new.promo = 'CREDIT' then 'credit' else new.promo end || ') · ' || new.code, new.id, null);
      end if;
      select * into ref from public.referrals where new_user = new.customer_id and rewarded_at is null for update;
      if ref.new_user is not null and new.warranty_of is null then
        update public.referrals set rewarded_at = now() where new_user = ref.new_user;
        amt := round(public.cf_num('ref_inv', 50))::integer;
        if amt > 0 then
          insert into public.credits (user_id, amt, note) values (ref.referrer, amt, 'Referral: natapos ang unang booking ni ' || nm);
          perform public.cf_push(ref.referrer, 'May ₱' || amt || ' credit ka!', 'Natapos na ang unang booking ni ' || nm || '. Awtomatikong ibabawas ito sa susunod mong booking.', './#me', 'ref');
        end if;
      end if;
    end if;
  end if;
  if new.q_status is distinct from old.q_status then
    if new.q_status = 'hinihintay' then perform public.cf_push(new.customer_id, 'May quote si ' || tn || ': ' || case when new.q_amt < 0 then '-₱' || abs(new.q_amt) else '+₱' || new.q_amt end, new.q_note || ' · Buksan para aprubahan o tanggihan', u, 'q' || new.id);
    elsif new.q_status = 'aprubado' then perform public.cf_push(new.tech_id, 'Inaprubahan ni ' || nm || ' ang quote mo', new.q_note, u, 'q' || new.id);
    elsif new.q_status = 'tinanggihan' then perform public.cf_push(new.tech_id, 'Hindi inaprubahan ni ' || nm || ' ang quote', new.q_note, u, 'q' || new.id);
    end if;
  end if;
  return null;
end $$;
-- (Hindi na kailangang gawin ulit ang trigger na bookings_after; ginagamit nito ang bagong bersyon ng function.)
