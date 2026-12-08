-- CoolFix 094: rate guide ng company. Ang company ang nagtatakda ng presyo ng bawat serbisyo para sa
-- mga kumpirmadong technician nila. Iisang listahan (Metro Manila at Probinsya), at hanggang ±50% lang
-- ng presyo ng CoolFix (catalog ng Metro Manila). Kailangan muna ang 093_company_profile.sql.
--
-- rates: {"<category k>": {"<serbisyo>": presyo}}. Walang laman = presyo ng CoolFix.
-- Sa server pa rin kinukuwenta ang presyo: inilalagay ng trigger ang company sa items.co (hindi galing sa app).

alter table public.companies add column if not exists rates jsonb not null default '{}'::jsonb;
alter table public.companies drop constraint if exists companies_rates_ok;
alter table public.companies add constraint companies_rates_ok
  check (jsonb_typeof(rates) = 'object' and length(rates::text) < 60000);

-- Presyo ng CoolFix (Metro Manila) ng isang serbisyo: batayan ng ±50%.
create or replace function public.cf_base_price(c text, n text) returns numeric
language sql stable security definer set search_path = public as $$
  select (s->>1)::numeric
  from jsonb_array_elements(coalesce((select value from public.settings where key = 'catalog'), '[]'::jsonb)) e,
       jsonb_array_elements(e->'g') g, jsonb_array_elements(g->1) s
  where e->>'k' = c and s->>0 = n and jsonb_typeof(s->1) = 'number' limit 1
$$;

-- Presyo ng company para sa serbisyo, o null kung wala, hindi aprubado ang company, o labas na sa ±50%
-- (hal. binago ng CoolFix ang presyo pagkatapos mag-save ang company).
create or replace function public.cf_co_rate(co uuid, c text, n text) returns numeric
language sql stable security definer set search_path = public as $$
  select r from (
    select case when jsonb_typeof(x.rates #> array[c, n]) = 'number' then (x.rates #>> array[c, n])::numeric end r,
           public.cf_base_price(c, n) b
    from public.companies x where x.id = co and x.status = 'aprubado') y
  where r is not null and b is not null and r >= round(b * 0.5) and r <= round(b * 1.5)
$$;

-- Company: i-save ang rate guide. Buong listahan ang ipinapadala (ang wala = presyo ng CoolFix).
create or replace function public.company_rates_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c text; sv jsonb; n text; v jsonb; b numeric;
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Mali ang rate guide'; end if;
  for c, sv in select * from jsonb_each(p) loop
    if jsonb_typeof(sv) <> 'object' then raise exception 'Mali ang rate guide'; end if;
    for n, v in select * from jsonb_each(sv) loop
      b := public.cf_base_price(c, n);
      if b is null then raise exception 'Wala na sa listahan ng CoolFix ang "%". I-refresh ang page', n; end if;
      if jsonb_typeof(v) <> 'number' or (v::text)::numeric <> trunc((v::text)::numeric) then
        raise exception 'Buong numero lang ang presyo ng "%"', n;
      end if;
      if (v::text)::numeric < round(b * 0.5) or (v::text)::numeric > round(b * 1.5) then
        raise exception 'Ang presyo ng "%" ay dapat ₱% hanggang ₱%', n, round(b * 0.5), round(b * 1.5);
      end if;
    end loop;
  end loop;
  update public.companies set rates = (select coalesce(jsonb_object_agg(k, val), '{}'::jsonb) from jsonb_each(p) e(k, val) where val <> '{}'::jsonb)
  where id = auth.uid();
  return (select rates from public.companies where id = auth.uid());
end $$;

-- Customer: rate guide ng company ng technician (para makita ang tamang presyo bago mag-book).
create or replace function public.tech_rates(t uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('company', c.name, 'rates', c.rates)
  from public.profiles p join public.companies c on c.id = p.company_id
  where p.id = t and p.role = 'technician' and p.company_ok and c.status = 'aprubado' and c.rates <> '{}'::jsonb
$$;

-- Presyo ng listahan ng serbisyo (pareho ng dati), at kung may items.co: presyo ng company kapag valid.
create or replace function public.cf_price(it jsonb, ok_unknown jsonb default '[]'::jsonb, out amt integer, out svc text)
language plpgsql stable security definer set search_path = public as $$
declare
  cat jsonb := coalesce(case when it->>'rg' = 'prov' then (select value from public.settings where key = 'catalog_prov') end,
                        (select value from public.settings where key = 'catalog'), '[]'::jsonb);
  oc jsonb := coalesce((select value from public.settings where key = 'other_charges'), '[]'::jsonb);
  cart jsonb := case when jsonb_typeof(it->'cart') = 'array' then it->'cart' else '[]'::jsonb end;
  cu jsonb := case when jsonb_typeof(it->'custom') = 'array' then it->'custom' else '[]'::jsonb end;
  co uuid := case when coalesce(it->>'co', '') ~ '^[0-9a-fA-F-]{36}$' then (it->>'co')::uuid end;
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
    if price is not null and co is not null then price := coalesce(public.cf_co_rate(co, x->>'c', x->>'n'), price); end if;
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
  amt := round((base + fx) * (1 + pct / 100)) + cus;
  svc := array_to_string(lines, '; ') || case when cardinality(ex) > 0 then ' + ' || array_to_string(ex, ', ') else '' end;
end $$;

-- Bagong booking: kung kumpirmadong technician ng aprubadong company na may rate guide, presyo ng company.
-- Tumatakbo pagkatapos ng bookings_prep_zcf at bago ang bookings_region (alphabetical), kaya ang Probinsya
-- na pagkuwenta sa region_booking ay gumagamit din ng items.co. Hindi pinagkakatiwalaan ang items.co mula sa app.
create or replace function public.co_booking_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare co uuid; pr record; p public.promo_codes;
begin
  if new.warranty_of is not null then return new; end if;    -- kinopya na ng prep_booking ang items ng orihinal
  new.items := case when jsonb_typeof(new.items) = 'object' then new.items else '{}'::jsonb end - 'co';
  select pf.company_id into co from public.profiles pf join public.companies c on c.id = pf.company_id
   where pf.id = new.tech_id and pf.role = 'technician' and pf.company_ok and c.status = 'aprubado' and c.rates <> '{}'::jsonb;
  if co is null or jsonb_typeof(new.items->'cart') is distinct from 'array' then return new; end if;
  new.items := new.items || jsonb_build_object('co', co);
  select * into pr from public.cf_price(new.items);
  new.amt := pr.amt; new.svc := pr.svc;
  if new.promo not in ('', 'CREDIT') then
    select * into p from public.promo_codes where code = new.promo;
    if p.kind = 'pct' then new.discount := round(new.amt * p.value / 100.0)::integer; end if;
  end if;
  new.discount := least(greatest(coalesce(new.discount, 0), 0), new.amt);
  return new;
end $$;
drop trigger if exists bookings_prep_zco on public.bookings;
create trigger bookings_prep_zco before insert on public.bookings
  for each row execute function public.co_booking_ins();

revoke execute on function public.cf_base_price(text, text), public.cf_co_rate(uuid, text, text),
  public.cf_price(jsonb, jsonb), public.co_booking_ins() from public, anon, authenticated;
revoke execute on function public.company_rates_save(jsonb), public.tech_rates(uuid) from public, anon;
grant execute on function public.company_rates_save(jsonb), public.tech_rates(uuid) to authenticated;
