-- CoolFix 020: bagong serbisyo (washing machine, electrician, plumber, civil works, TV, computer, water heater, cellphone).
-- Ligtas patakbuhin ulit. Kailangan muna ang 018.

-- Dami hanggang 200 (para sa sqm, araw, point, piraso, tangke). Kapareho ng 017 prep_booking maliban dito.
create or replace function public.prep_booking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t record; it jsonb := new.items; w public.bookings; p public.promo_codes; cr record;
  cat jsonb := coalesce((select value from public.settings where key = 'catalog'), '[]'::jsonb);
  oc jsonb := coalesce((select value from public.settings where key = 'other_charges'), '[]'::jsonb);
  x jsonb; c jsonb; o jsonb; price numeric; q integer; d integer := 0;
  base numeric := 0; fx numeric := 0; pct numeric := 0; lines text[] := '{}'; ex text[] := '{}';
begin
  new.cust_note := left(coalesce(new.cust_note, ''), 500);
  if new.warranty_of is not null then
    -- Libreng balik: sa parehong technician, habang may warranty pa ang natapos na booking.
    select * into w from public.bookings where id = new.warranty_of;
    if w.id is null or w.customer_id <> new.customer_id or w.status <> 'Natapos' then
      raise exception 'Walang ganitong natapos na booking';
    end if;
    if w.warranty_until is null or w.warranty_until < now() then
      raise exception 'Tapos na ang warranty ng booking na ito';
    end if;
    if exists (select 1 from public.bookings b where b.warranty_of = w.id and b.status in ('Bago','Tinanggap','Papunta na','Dumating na')) then
      raise exception 'May warranty request ka na para sa booking na ito';
    end if;
    if length(trim(new.cust_note)) < 5 then raise exception 'Ilarawan ang problema'; end if;
    new.tech_id := w.tech_id; new.items := w.items; new.amt := 0; new.booking_fee := 0; new.rate := 0;
    new.svc := 'Warranty: ' || regexp_replace(w.svc, '^Warranty: ', '');
    new.discount := 0; new.promo := ''; new.plan_id := null;
  else
    if it is null or jsonb_typeof(it->'cart') is distinct from 'array'
       or jsonb_array_length(it->'cart') = 0 or jsonb_array_length(it->'cart') > 30 then
      raise exception 'Luma na ang bersyon ng app. I-refresh ang page at subukan ulit';
    end if;
    for x in select * from jsonb_array_elements(it->'cart') loop
      q := case when jsonb_typeof(x->'q') = 'number' then (x->>'q')::numeric::integer end;
      if q is null or q < 1 or q > 200 then raise exception 'Mali ang dami ng serbisyo'; end if;
      select e into c from jsonb_array_elements(cat) e where e->>'k' = x->>'c' limit 1;
      price := null;
      if c is not null then
        select (s->>1)::numeric into price from jsonb_array_elements(c->'g') g, jsonb_array_elements(g->1) s
         where s->>0 = x->>'n' and jsonb_typeof(s->1) = 'number' limit 1;
      end if;
      if price is null then raise exception 'Wala na sa listahan ang "%". I-refresh ang page', x->>'n'; end if;
      base := base + price * q;
      lines := lines || ((c->>'t') || ': ' || (x->>'n') || case when q > 1 then ' ×' || q else '' end);
    end loop;
    for o in select * from jsonb_array_elements(oc) loop
      if coalesce((o->>'a')::boolean, false) or coalesce((it->'extras') ? (o->>'n'), false) then
        if o->>'k' = 'fixed' and jsonb_typeof(o->'p') = 'number' then fx := fx + (o->>'p')::numeric;
        elsif o->>'k' = 'pct' and jsonb_typeof(o->'p') = 'number' then pct := pct + (o->>'p')::numeric;
        end if;
        if not coalesce((o->>'a')::boolean, false) then ex := ex || (o->>'n'); end if;
      end if;
    end loop;
    new.amt := round((base + fx) * (1 + pct / 100));
    new.svc := array_to_string(lines, '; ') || case when cardinality(ex) > 0 then ' + ' || array_to_string(ex, ', ') else '' end;
    new.booking_fee := greatest(0, round(public.cf_num('booking_fee', 0)));
    new.rate := least(100, greatest(0, round(public.cf_num('commission_pct', 20))));
    if auth.uid() is not null then new.plan_id := null; end if;   -- ang cron lang ang naglalagay nito
  end if;
  new.pay_method := 'cash';
  new.cust_phone := '';
  new.cust_name := coalesce((select name from public.profiles where id = new.customer_id), new.cust_name);
  new.extra_amt := 0; new.extra_note := ''; new.q_amt := null; new.q_note := ''; new.q_status := 'wala'; new.q_at := null;
  new.final_amt := null; new.commission := null; new.done_at := null; new.warranty_until := null;
  new.rating := null; new.review := ''; new.rated_at := null;

  select role, name, services, cert_type, doc_status into t from public.profiles where id = new.tech_id;
  new.tech_name := coalesce(t.name, new.tech_name);
  if new.warranty_of is null then
    if public.wallet_low(new.tech_id) then
      raise exception 'Hindi available ngayon ang technician na ito. Pumili ng iba';
    end if;
    if (new.svc ilike 'Aircon Install%' or exists (
          select 1 from jsonb_array_elements_text(coalesce((select value from public.settings where key = 'nc2_only'), '[]'::jsonb)) y
          where position(lower(y) in lower(new.svc)) > 0))
       and not (t.cert_type = 'nc2' and t.doc_status = 'aprubado') then
      raise exception 'NC II certified na technician lang ang pwede sa serbisyong ito';
    end if;
    -- Discount: promo code kung may inilagay, kung wala ay ang pinakalumang credit ng customer.
    new.discount := 0;
    if coalesce(trim(new.promo), '') <> '' then
      select * into p from public.promo_codes where code = upper(trim(new.promo));
      if p.code is null or not p.active or (p.expires_at is not null and p.expires_at < now()) then
        raise exception 'Hindi valid o expired na ang promo code';
      end if;
      perform pg_advisory_xact_lock(hashtext('promo:' || p.code));
      if p.max_uses is not null and (select count(*) from public.bookings where promo = p.code and status not in ('Kinansela', 'Tinanggihan')) >= p.max_uses then
        raise exception 'Naubos na ang promo code na ito';
      end if;
      if exists (select 1 from public.bookings where customer_id = new.customer_id and promo = p.code and status not in ('Kinansela', 'Tinanggihan')) then
        raise exception 'Nagamit mo na ang promo code na ito';
      end if;
      if p.first_only and exists (select 1 from public.bookings where customer_id = new.customer_id and status not in ('Kinansela', 'Tinanggihan')) then
        raise exception 'Para lang sa unang booking ang promo code na ito';
      end if;
      d := case when p.kind = 'pct' then round(new.amt * p.value / 100.0)::integer else p.value end;
      new.promo := p.code;
    else
      new.promo := '';
      select id, amt into cr from public.credits where user_id = new.customer_id and booking_id is null order by created_at, id limit 1 for update skip locked;
      if cr.id is not null then
        d := cr.amt; new.promo := 'CREDIT';
        update public.credits set booking_id = new.id where id = cr.id;
      end if;
    end if;
    new.discount := least(greatest(d, 0), new.amt);
  end if;
  if new.sched_at is not null then
    if new.sched_at < now() - interval '5 minutes' then
      raise exception 'Lumipas na ang oras na pinili mo. Pumili ng ibang oras';
    end if;
    if new.sched_at > now() + interval '31 days' then
      raise exception 'Hanggang 30 araw lang ang advance booking';
    end if;
    perform pg_advisory_xact_lock(hashtext(new.tech_id::text));
    if exists (select 1 from public.bookings b
               where b.tech_id = new.tech_id and b.sched_at is not null
                 and b.status in ('Bago','Tinanggap','Papunta na','Dumating na')
                 and abs(extract(epoch from (b.sched_at - new.sched_at))) < 7200) then
      raise exception 'May booking na ang technician sa oras na ito. Pumili ng ibang oras';
    end if;
  end if;
  return new;
end $$;

-- FRP / Google account bypass: kailangan ng proof of ownership.
alter table public.bookings add column if not exists own_proof boolean not null default false;
create or replace function public.site_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare w public.bookings;
begin
  if new.warranty_of is not null then
    select * into w from public.bookings where id = new.warranty_of;
    new.site := coalesce(w.site, 'bahay'); new.pmo := coalesce(w.pmo, 'wala'); new.pmo_fee := 0;   -- libre ang balik
    return new;
  end if;
  if new.svc ~* 'FRP' and not coalesce(new.own_proof, false) then
    raise exception 'Kailangan ang proof of ownership para sa FRP bypass';
  end if;
  if new.site is null or new.site not in ('bahay', 'condo', 'subdivision', 'commercial') then new.site := 'bahay'; end if;
  if new.site = 'bahay' then new.pmo := 'wala';
  elsif new.pmo is null or new.pmo not in ('wala', 'customer', 'tech') then new.pmo := 'customer';
  end if;
  new.pmo_fee := case when new.pmo = 'tech' then greatest(0, round(public.cf_num('pmo_fee', 150)))::integer else 0 end;
  if new.pmo_fee > 0 then
    new.amt := new.amt + new.pmo_fee;
    new.svc := new.svc || ' + PMO permit (technician ang kukuha)';
  end if;
  return new;
end $$;
create or replace function public.site_booking_upd() returns trigger
language plpgsql security definer set search_path = public as $$
declare d numeric;
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.site is distinct from old.site or new.pmo is distinct from old.pmo or new.pmo_fee is distinct from old.pmo_fee or new.own_proof is distinct from old.own_proof) then
    raise exception 'Bawal baguhin ang detalye ng booking';
  end if;
  if new.status = 'Natapos' and old.status is distinct from 'Natapos' then
    new.commission := greatest(0, round((new.final_amt - coalesce(new.pmo_fee, 0)) * new.rate / 100.0));
    if new.warranty_of is null then
      if new.svc ~* 'repair' then d := public.cf_num('warranty_repair_days', 45); end if;
      if new.svc ~* 'cleaning' then d := greatest(coalesce(d, 0), public.cf_num('warranty_clean_days', 7)); end if;
      if d is not null then new.warranty_until := now() + make_interval(days => round(d)::integer); end if;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.prep_booking(), public.site_booking_ins(), public.site_booking_upd() from public, anon, authenticated;

-- Idagdag ang mga bagong kategorya sa catalog (hindi ginagalaw ang dati; nilalaktawan kung meron na).
update public.settings s set value = s.value || coalesce((
  select jsonb_agg(c) from jsonb_array_elements('[{"k": "Washing machine", "t": "Washing Machine", "d": "Linis at repair ng washing machine", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["General cleaning: top load", 1500], ["General cleaning: front load", 2500], ["Hindi umiikot / hindi nag-spin", 1500], ["Drain pump repair o replacement", 1500], ["Belt replacement", 900], ["Water inlet valve replacement", 1000], ["Timer / control board repair", 2000], ["Motor replacement", 2000], ["Bearing replacement (front load)", 3500], ["Leak repair", 1200], ["Installation", 1000]]]]}, {"k": "Electrician", "t": "Electrician", "d": "Outlet, ilaw, breaker, wiring", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Inspection / check-up", 500], ["Outlet o switch install/palit (kada point)", 350], ["Light fixture install (kada piraso)", 500], ["Ceiling fan install", 1000], ["Troubleshooting (short circuit, nagti-trip)", 1500], ["Circuit breaker replacement", 800], ["Panel board install", 5000], ["Dedicated line para sa aircon", 3500], ["Water heater install (electrical)", 1500], ["Rewiring (kada point)", 600], ["Meralco / bagong metro, tulong sa requirements", 8000]]]]}, {"k": "Plumber", "t": "Plumber", "d": "Barado, tulo, gripo, inidoro", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Inspection / check-up", 500], ["Barado na lababo o drain", 1200], ["Barado na inidoro", 1500], ["Faucet replacement", 600], ["Bidet install", 600], ["Leaking pipe repair", 1500], ["Leak detection", 3000], ["Lababo / sink install", 1500], ["Toilet (inidoro) install", 2000], ["Shower / water heater install (plumbing)", 1500], ["Water pump install", 3000], ["Septic tank siphoning (malabas) (kada tangke)", 12000]]]]}, {"k": "Civil works", "t": "Civil Works", "d": "Mason, tiles, pintura, kisame, bubong", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Mason / karpintero (kada araw)", 1200], ["Helper (kada araw)", 800], ["Tile installation (kada sqm)", 450], ["Painting (kada sqm)", 150], ["Ceiling install (gypsum o hardiflex) (kada sqm)", 600], ["Wall plastering (kada sqm)", 300], ["CHB wall (kada sqm)", 500], ["Waterproofing (kada sqm)", 350], ["Roof leak repair", 5000], ["Pinto install (door + jamb)", 1500]]]]}, {"k": "TV repair", "t": "TV Technician", "d": "Repair, wall mount at setup ng TV", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["Walang power (power supply repair)", 2000], ["May sound pero walang picture (backlight)", 2500], ["Mainboard repair", 2500], ["T-con board repair o palit", 1800], ["Walang sound / speaker repair", 1200], ["Software / firmware update, reset", 800], ["TV wall mount installation", 1200], ["TV setup (cable, WiFi, apps)", 600], ["Pull-out / home service fee", 500]]]]}, {"k": "Computer repair", "t": "Computer Technician", "d": "Laptop, desktop, printer at WiFi", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["OS reformat / reinstall + drivers", 1000], ["Virus / malware removal", 800], ["Software install", 500], ["Data backup / transfer", 800], ["Data recovery", 5000], ["RAM / SSD upgrade install", 600], ["Laptop cleaning + thermal paste", 1000], ["Desktop cleaning", 600], ["Laptop screen replacement", 1000], ["Laptop keyboard replacement", 1000], ["Charging port / DC jack repair", 1500], ["Motherboard repair (chip-level)", 4000], ["PC build / assembly", 2000], ["Printer repair / setup", 1000], ["WiFi / network setup", 2000]]]]}, {"k": "Water heater", "t": "Water Heater Technician", "d": "Install at repair ng water heater", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 500], ["Installation: single point", 1500], ["Installation: multi-point / storage type", 4000], ["Ayaw uminit (heating element o thermostat)", 1200], ["Nagti-trip ang breaker / may kuryenteng tumatagas", 1500], ["Leak repair", 1200], ["Descaling at cleaning", 1000], ["PCB / control board replacement", 1500], ["Lipat o reinstall", 1500]]]]}, {"k": "Cellphone repair", "t": "Cellphone Technician", "d": "Screen, battery, charging port, software", "n": "Labor lang. Hindi kasama ang piyesa o materyales. Base sa Metro Manila rates.", "g": [["Mga serbisyo", [["Check-up / diagnosis", 300], ["Screen / LCD replacement (Android)", 800], ["Screen replacement (iPhone)", 1500], ["Battery replacement", 800], ["Charging port repair o palit", 800], ["Back glass replacement", 1500], ["Speaker / mic repair", 700], ["Camera repair o palit", 800], ["Software reflash / reset", 800], ["FRP / Google account bypass", 800], ["Water damage cleaning", 1500], ["Board-level repair", 3000], ["Data transfer / backup", 500], ["Tempered glass install", 150]]]]}]'::jsonb) c
  where not exists (select 1 from jsonb_array_elements(s.value) e where e->>'k' = c->>'k')), '[]'::jsonb)
where s.key = 'catalog';
