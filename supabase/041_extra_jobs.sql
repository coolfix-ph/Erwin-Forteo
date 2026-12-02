-- CoolFix 041: dagdag na trabaho habang ongoing ang booking.
-- 1) Custom na trabaho: pangalan + napagkasunduang presyo (items.custom = [{n, p}]). Technician lang ang
--    pwedeng magdagdag o magbago nito; kailangang aprubahan ng customer bago madagdag sa bill.
-- 2) Serbisyong "per kilo" (ika-3 elemento ng serbisyo sa catalog = 'kg'): pwedeng may decimal ang dami
--    (hal. 1.8 kg), para sa freon charging na aktwal na kilo ang singil.
-- Ligtas itong patakbuhin nang higit sa isang beses. Patakbuhin nang hiwa-hiwalay ang bawat bahagi (A, B, C).

-- ===== A. Presyo ng listahan (catalog + custom) =====
create or replace function public.cf_price(it jsonb, ok_unknown jsonb default '[]'::jsonb, out amt integer, out svc text)
language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb := coalesce((select value from public.settings where key = 'catalog'), '[]'::jsonb);
  oc jsonb := coalesce((select value from public.settings where key = 'other_charges'), '[]'::jsonb);
  cart jsonb := case when jsonb_typeof(it->'cart') = 'array' then it->'cart' else '[]'::jsonb end;
  cu jsonb := case when jsonb_typeof(it->'custom') = 'array' then it->'custom' else '[]'::jsonb end;
  x jsonb; c jsonb; sv jsonb; o jsonb; price numeric; q numeric; kg boolean; cp integer; cn text;
  base numeric := 0; fx numeric := 0; pct numeric := 0; cus integer := 0; lines text[] := '{}'; ex text[] := '{}';
begin
  if jsonb_array_length(cart) + jsonb_array_length(cu) = 0 then raise exception 'Pumili ng kahit isang serbisyo'; end if;
  if jsonb_array_length(cart) > 30 or jsonb_array_length(cu) > 15 then raise exception 'Masyadong maraming serbisyo'; end if;
  for x in select * from jsonb_array_elements(cart) loop
    q := case when jsonb_typeof(x->'q') = 'number' then (x->>'q')::numeric end;
    c := null; sv := null; price := null;
    select e into c from jsonb_array_elements(cat) e where e->>'k' = x->>'c' limit 1;
    if c is not null then
      select s into sv from jsonb_array_elements(c->'g') g, jsonb_array_elements(g->1) s
       where s->>0 = x->>'n' and jsonb_typeof(s->1) = 'number' limit 1;
      price := (sv->>1)::numeric;
    end if;
    kg := coalesce(sv->>2, '') = 'kg';
    if q is null or (kg and (q < 0.1 or q > 50 or q * 10 <> trunc(q * 10)))
       or (not kg and (q < 1 or q > 200 or q <> trunc(q))) then
      raise exception 'Mali ang dami ng serbisyo';
    end if;
    if price is null then
      if not exists (select 1 from jsonb_array_elements(ok_unknown) u where u->>'c' = x->>'c' and u->>'n' = x->>'n') then
        raise exception 'Wala na sa listahan ang "%". I-refresh ang page', x->>'n';
      end if;
      price := 0;
    end if;
    base := base + price * q;
    lines := lines || (coalesce(c->>'t', x->>'c') || ': ' || (x->>'n')
      || case when kg then ' · ' || trim(to_char(q, 'FM990.0')) || ' kg' when q > 1 then ' ×' || q::integer else '' end);
  end loop;
  for x in select * from jsonb_array_elements(cu) loop
    cn := trim(coalesce(x->>'n', ''));
    cp := case when jsonb_typeof(x->'p') = 'number' and (x->>'p')::numeric = trunc((x->>'p')::numeric) then (x->>'p')::numeric::integer end;
    if char_length(cn) < 2 or char_length(cn) > 80 then raise exception 'Ilagay ang pangalan ng dagdag na trabaho'; end if;
    if cp is null or cp < 1 or cp > 200000 then raise exception 'Mali ang presyo ng "%"', cn; end if;
    cus := cus + cp;
    lines := lines || ('Dagdag na trabaho: ' || cn || ' (₱' || to_char(cp, 'FM999,999,990') || ')');
  end loop;
  for o in select * from jsonb_array_elements(oc) loop
    if coalesce((o->>'a')::boolean, false) or coalesce((it->'extras') ? (o->>'n'), false) then
      if o->>'k' = 'fixed' and jsonb_typeof(o->'p') = 'number' then fx := fx + (o->>'p')::numeric;
      elsif o->>'k' = 'pct' and jsonb_typeof(o->'p') = 'number' then pct := pct + (o->>'p')::numeric;
      end if;
      if not coalesce((o->>'a')::boolean, false) then ex := ex || (o->>'n'); end if;
    end if;
  end loop;
  -- Napagkasunduang presyo ang custom: hindi na pinapatungan ng % na singil.
  amt := round((base + fx) * (1 + pct / 100)) + cus;
  svc := array_to_string(lines, '; ') || case when cardinality(ex) > 0 then ' + ' || array_to_string(ex, ', ') else '' end;
end $$;
revoke execute on function public.cf_price(jsonb, jsonb) from public, anon, authenticated;

-- ===== B. Magmungkahi ng pagbabago (may custom na trabaho na) =====
create or replace function public.edit_ask(bid bigint, p_items jsonb, p_note text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare
  b public.bookings; me text; t record; nw record; oa integer := 0; os text := ''; ext jsonb; it jsonb; old_cart jsonb; old_cu jsonb; cu jsonb;
  na integer; ns text; eid bigint;
begin
  select * into b from public.bookings where id = bid for update;
  if b.id is null or auth.uid() not in (b.customer_id, b.tech_id) then raise exception 'Hindi mo booking ito'; end if;
  me := case when auth.uid() = b.tech_id then 'technician' else 'customer' end;
  if b.status not in ('Tinanggap', 'Papunta na', 'Dumating na') then
    raise exception 'Pwede lang i-edit ang serbisyo habang ongoing ang booking';
  end if;
  if exists (select 1 from public.booking_edits where booking_id = bid and status = 'hinihintay') then
    raise exception 'May hinihintay pang pagbabago sa serbisyo. Sagutin o bawiin muna iyon';
  end if;
  old_cart := case when jsonb_typeof(b.items->'cart') = 'array' then b.items->'cart' else '[]'::jsonb end;
  old_cu := case when jsonb_typeof(b.items->'custom') = 'array' then b.items->'custom' else '[]'::jsonb end;
  ext := case when jsonb_typeof(b.items->'extras') = 'array' then b.items->'extras' else '[]'::jsonb end;
  if p_items is null or jsonb_typeof(p_items) <> 'object' then raise exception 'Pumili ng kahit isang serbisyo'; end if;
  -- Technician lang ang nagtatakda ng presyo ng custom na trabaho.
  cu := case when me = 'customer' then old_cu
             when jsonb_typeof(p_items->'custom') = 'array' then (select coalesce(jsonb_agg(jsonb_build_object('n', trim(x->>'n'), 'p', x->'p')), '[]'::jsonb) from jsonb_array_elements(p_items->'custom') x)
             else '[]'::jsonb end;
  it := case when jsonb_typeof(b.items) = 'object' then b.items else '{}'::jsonb end || jsonb_build_object(
    'cart', (select coalesce(jsonb_agg(jsonb_build_object('c', x->>'c', 'n', x->>'n', 'q', x->'q')), '[]'::jsonb)
             from jsonb_array_elements(case when jsonb_typeof(p_items->'cart') = 'array' then p_items->'cart' else '[]'::jsonb end) x),
    'custom', cu, 'extras', ext);
  select * into nw from public.cf_price(it, old_cart);
  if jsonb_array_length(old_cart) + jsonb_array_length(old_cu) > 0 then
    select p.amt, p.svc into oa, os from public.cf_price(jsonb_build_object('cart', old_cart, 'custom', old_cu, 'extras', ext), old_cart) p;
  end if;
  if nw.svc = os then raise exception 'Walang binago sa serbisyo'; end if;
  na := greatest(case when b.warranty_of is null then 1 else 0 end, b.amt + nw.amt - oa);
  ns := case when b.warranty_of is not null then 'Warranty: ' else '' end || nw.svc
        || case when b.svc like '%PMO permit (technician ang kukuha)%' then ' + PMO permit (technician ang kukuha)' else '' end;
  select cert_type, doc_status into t from public.profiles where id = b.tech_id;
  if (ns ilike '%Aircon Install%' or exists (
        select 1 from jsonb_array_elements_text(coalesce((select value from public.settings where key = 'nc2_only'), '[]'::jsonb)) y
        where position(lower(y) in lower(ns)) > 0))
     and not (t.cert_type = 'nc2' and t.doc_status = 'aprubado') then
    raise exception 'NC II certified na technician lang ang pwede sa serbisyong ito';
  end if;
  insert into public.booking_edits (booking_id, by_id, by_role, items, old_svc, new_svc, old_amt, new_amt, note, ok_c, ok_t)
  values (bid, auth.uid(), me, it, b.svc, ns, b.amt, na, left(coalesce(trim(p_note), ''), 300), me = 'customer', me = 'technician')
  returning id into eid;
  perform public.cf_push(case when me = 'customer' then b.tech_id else b.customer_id end,
    case when me = 'technician' then 'May dagdag na trabaho sa booking ' || b.code else 'May binagong serbisyo sa booking ' || b.code end,
    'Bagong total ng serbisyo: ₱' || na || '. Buksan para aprubahan.', './#b=' || b.id, 'e' || b.id);
  return eid;
end $$;
revoke execute on function public.edit_ask(bigint, jsonb, text) from public, anon;
grant execute on function public.edit_ask(bigint, jsonb, text) to authenticated;

-- ===== C. Tsek =====
select (select count(*) from pg_proc where proname in ('cf_price', 'edit_ask') and pronamespace = 'public'::regnamespace) as functions_ok;
