-- CoolFix 030: resibo, palit ng email/password ng technician, at bagong presyo (Aircon Installation at iba pa).
-- Ligtas itong patakbuhin nang higit sa isang beses.

-- 1) Aircon Installation: bagong kategorya pagkatapos ng Aircon Repair (o papalitan kung meron na).
update public.settings s set value = (
  with cur as (select e, ord from jsonb_array_elements(s.value) with ordinality x(e, ord) where e->>'k' <> 'Aircon install'),
       pos as (select coalesce(max(ord) filter (where e->>'k' = 'Aircon repair'), 0) p from cur)
  select jsonb_agg(e order by o)
  from (select e, ord::numeric o from cur
        union all select '{"k": "Aircon install", "t": "Aircon Installation", "d": "Bagong kabit ayon sa brand at HP, dismantling, bracket at add-ons", "n": "Kasama na ang standard installation materials at unang 10 ft ng tubo. Ang sobrang tubo (excess pipe) ay kada ft. Hiwalay ang add-ons.", "g": [["Daikin · unang 10 ft ng tubo", [["Daikin Split Wall 0.8 HP", 7500], ["Daikin Split Wall 1 HP", 7500], ["Daikin Split Wall 1.5 HP", 7500], ["Daikin Split Wall 2 HP", 8500], ["Daikin Split Wall 2.5 HP", 8500], ["Daikin Split Wall 3 HP", 9000], ["Daikin Floor Mounted 3 HP", 10500], ["Daikin Floor Mounted 3 TR", 13500], ["Daikin Floor Mounted 5 TR", 15500], ["Daikin Wall 0.8 HP excess pipe (kada ft)", 400], ["Daikin Wall 1 HP excess pipe (kada ft)", 400], ["Daikin Wall 1.5 HP excess pipe (kada ft)", 400], ["Daikin Wall 2 HP excess pipe (kada ft)", 450], ["Daikin Wall 2.5 HP excess pipe (kada ft)", 450], ["Daikin Wall 3 HP excess pipe (kada ft)", 500], ["Daikin Floor 3 HP excess pipe (kada ft)", 500], ["Daikin Floor 3 TR excess pipe (kada ft)", 500], ["Daikin Floor 5 TR excess pipe (kada ft)", 600]]], ["Mitsubishi · unang 10 ft ng tubo", [["Mitsubishi Split Wall 1 HP", 7500], ["Mitsubishi Split Wall 1.5 HP", 7500], ["Mitsubishi Split Wall 2 HP", 7500], ["Mitsubishi Split Wall 2.5 HP", 8500], ["Mitsubishi Split Wall 3 HP", 8500], ["Mitsubishi Split Wall 4 HP", 9500], ["Mitsubishi Floor Mounted 3 TR", 14000], ["Mitsubishi Floor Mounted 5 TR", 14000], ["Mitsubishi Wall 1 HP excess pipe (kada ft)", 400], ["Mitsubishi Wall 1.5 HP excess pipe (kada ft)", 400], ["Mitsubishi Wall 2 HP excess pipe (kada ft)", 450], ["Mitsubishi Wall 2.5 HP excess pipe (kada ft)", 450], ["Mitsubishi Wall 3 HP excess pipe (kada ft)", 500], ["Mitsubishi Wall 4 HP excess pipe (kada ft)", 550], ["Mitsubishi Floor 3 TR excess pipe (kada ft)", 550], ["Mitsubishi Floor 5 TR excess pipe (kada ft)", 550]]], ["Carrier / Condura · unang 10 ft ng tubo", [["Carrier / Condura Split Wall 1 HP", 8000], ["Carrier / Condura Split Wall 1.5 HP", 8500], ["Carrier / Condura Split Wall 2 HP", 8500], ["Carrier / Condura Split Wall 2.5 HP", 9000], ["Carrier / Condura Split Wall 3 HP", 9000], ["Carrier / Condura Floor Mounted 3 HP", 9000], ["Carrier / Condura Floor Mounted 3 TR", 12000], ["Carrier / Condura Floor Mounted 5 TR", 14000], ["Carrier / Condura Wall 1 HP excess pipe (kada ft)", 330], ["Carrier / Condura Wall 1.5 HP excess pipe (kada ft)", 350], ["Carrier / Condura Wall 2 HP excess pipe (kada ft)", 350], ["Carrier / Condura Wall 2.5 HP excess pipe (kada ft)", 400], ["Carrier / Condura Wall 3 HP excess pipe (kada ft)", 400], ["Carrier / Condura Floor 3 HP excess pipe (kada ft)", 400], ["Carrier / Condura Floor 3 TR excess pipe (kada ft)", 400], ["Carrier / Condura Floor 5 TR excess pipe (kada ft)", 450]]], ["TCL · unang 10 ft ng tubo", [["TCL Split Wall 0.8 HP", 7500], ["TCL Split Wall 1 HP", 7500], ["TCL Split Wall 1.5 HP", 7500], ["TCL Split Wall 2 HP", 8500], ["TCL Split Wall 2.5 HP", 8500], ["TCL Split Wall 3 HP", 9000], ["TCL Floor Mounted 3 HP", 15000], ["TCL Floor Mounted 3 TR", 15000], ["TCL Floor Mounted 5 TR", 18000], ["TCL Wall 0.8 HP excess pipe (kada ft)", 400], ["TCL Wall 1 HP excess pipe (kada ft)", 400], ["TCL Wall 1.5 HP excess pipe (kada ft)", 450], ["TCL Wall 2 HP excess pipe (kada ft)", 450], ["TCL Wall 2.5 HP excess pipe (kada ft)", 550], ["TCL Wall 3 HP excess pipe (kada ft)", 550], ["TCL Floor 3 HP excess pipe (kada ft)", 500], ["TCL Floor 3 TR excess pipe (kada ft)", 550], ["TCL Floor 5 TR excess pipe (kada ft)", 550]]], ["Samsung · unang 10 ft ng tubo", [["Samsung Split Wall 1 HP", 7500], ["Samsung Split Wall 1.5 HP", 8000], ["Samsung Split Wall 2 HP", 8500], ["Samsung Split Wall 2.5 HP", 8500], ["Samsung Split Wall 3 HP", 9000], ["Samsung Floor Mounted 3 HP", 10500], ["Samsung Floor Mounted 3 TR", 13500], ["Samsung Floor Mounted 5 TR", 15500], ["Samsung Wall 1 HP excess pipe (kada ft)", 400], ["Samsung Wall 1.5 HP excess pipe (kada ft)", 450], ["Samsung Wall 2 HP excess pipe (kada ft)", 450], ["Samsung Wall 2.5 HP excess pipe (kada ft)", 500], ["Samsung Wall 3 HP excess pipe (kada ft)", 500], ["Samsung Floor 3 HP excess pipe (kada ft)", 500], ["Samsung Floor 3 TR excess pipe (kada ft)", 500], ["Samsung Floor 5 TR excess pipe (kada ft)", 600]]], ["Hitachi · unang 10 ft ng tubo", [["Hitachi Split Wall 0.8 HP", 8000], ["Hitachi Split Wall 1 HP", 8000], ["Hitachi Split Wall 1.5 HP", 8500], ["Hitachi Split Wall 2 HP", 8500], ["Hitachi Split Wall 2.5 HP", 9000], ["Hitachi Split Wall 3 HP", 9000], ["Hitachi Floor Mounted 3 TR", 14000], ["Hitachi Floor Mounted 5 TR", 15500], ["Hitachi Wall 0.8 HP excess pipe (kada ft)", 400], ["Hitachi Wall 1 HP excess pipe (kada ft)", 400], ["Hitachi Wall 1.5 HP excess pipe (kada ft)", 400], ["Hitachi Wall 2 HP excess pipe (kada ft)", 450], ["Hitachi Wall 2.5 HP excess pipe (kada ft)", 450], ["Hitachi Wall 3 HP excess pipe (kada ft)", 500], ["Hitachi Floor 3 TR excess pipe (kada ft)", 450], ["Hitachi Floor 5 TR excess pipe (kada ft)", 500]]], ["Dismantling at hauling", [["Dismantling: Window Type (lahat ng HP)", 500], ["Dismantling: Split Type 0.8-3 HP", 2500], ["Dismantling: Floor Standing / Ceiling Cassette 3-5 TR", 4500], ["Hauling ng aircon (ACU) 6 ft pataas", 2000]]], ["Special bracket", [["Special bracket: L type / indoor / side / roof type", 2500], ["Special bracket: may catwalk", 4500]]], ["Add-ons (hindi kasama sa standard installation)", [["Indoor breaker", 1500], ["Outdoor breaker (NEMA3R)", 2500], ["Feeder line / supply wire at labor (kada metro)", 300], ["Electrical labor: unang 3 metro", 800], ["Electrical labor: 4 metro pataas", 1500], ["Glass cutting", 2500], ["Restoration ng ceiling (kung kailangan)", 2500], ["Ceiling layout (copper tube o electrical)", 1500], ["Chipping (kada metro)", 500], ["Coring (kada butas)", 500], ["Excess PVC drain (kada piraso)", 250], ["Cladding (kada metro)", 1500], ["Scaffolding (kada set)", 1500]]]]}'::jsonb, (select p from pos) + 0.5) z
)
where s.key = 'catalog';

-- 2) Aircon Repair: dagdag na check-up fee at reprocess / refrigerant charging (hindi ginagalaw ang dati).
update public.settings s set value = (
  select jsonb_agg(case when e->>'k' <> 'Aircon repair' then e else
    jsonb_set(e, '{g}', (
      select jsonb_agg(case when gi = 1 and not (g->1) @> '[["Check-up fee: window at wall mounted", 600]]'::jsonb
                            then jsonb_build_array(g->0, (g->1) || '[["Check-up fee: window at wall mounted", 600], ["Check-up fee: 3 TR at ceiling cassette", 1000]]'::jsonb) else g end order by gi)
      from jsonb_array_elements(e->'g') with ordinality y(g, gi)
    ) || case when exists (select 1 from jsonb_array_elements(e->'g') g where g->>0 = 'Reprocess / refrigerant charging')
              then '[]'::jsonb else jsonb_build_array('["Reprocess / refrigerant charging", [["Reprocess / Refrigerant Charging 0.8-2 HP", 4500], ["Reprocess / Refrigerant Charging 2.5-3 HP", 5000], ["Reprocess / Refrigerant Charging 3-5 TR (floor mounted / ceiling cassette)", 8500]]]'::jsonb) end)
  end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord)
)
where s.key = 'catalog';

-- 3) NC II lang ang buong Aircon Installation (kahit hindi ito ang unang serbisyo sa cart).
insert into public.settings (key, value) values ('nc2_only', '["Aircon Installation"]'::jsonb)
on conflict (key) do update set value = case when public.settings.value ? 'Aircon Installation' then public.settings.value
  else '["Aircon Installation"]'::jsonb || public.settings.value end;

-- 4) Palit ng email: kapag nakumpirma na ang bagong email sa Supabase Auth, sinusundan ito ng profile.
create or replace function public.guard_role() returns trigger
language plpgsql security definer set search_path = public as $$
declare need_ok boolean := coalesce((select (value)::text::boolean from public.settings where key = 'require_doc_approval'), true);
begin
  if new.role is distinct from old.role and not public.is_admin()
     and (new.role = 'admin' or old.role = 'admin') then
    raise exception 'Bawal baguhin ang role na ito';
  end if;
  if not public.is_admin() then
    if new.docs is distinct from old.docs or new.cert_type is distinct from old.cert_type then
      new.doc_status := 'sinusuri';
    end if;
    if new.doc_status is distinct from old.doc_status and new.doc_status not in ('sinusuri') then
      raise exception 'Ang admin lang ang pwedeng mag-apruba ng dokumento';
    end if;
    if new.doc_status is distinct from old.doc_status then new.doc_note := ''; end if;
    if new.role = 'technician' and new.online and not old.online then
      if need_ok and new.doc_status <> 'aprubado' then
        raise exception 'Hindi pa aprubado ang mga dokumento mo';
      elsif not need_ok and new.doc_status not in ('sinusuri', 'aprubado') then
        raise exception 'Mag-upload muna ng mga dokumento';
      end if;
    end if;
  end if;
  if new.role = 'technician' and (new.doc_status = 'tinanggihan' or (need_ok and new.doc_status <> 'aprubado')) then
    new.online := false;
  end if;
  new.id := old.id; new.created_at := old.created_at;
  -- Ang email sa profile ay pwede lang maging ang totoong login email (mula sa auth.users).
  if new.email is distinct from old.email
     and new.email is distinct from (select u.email from auth.users u where u.id = old.id) then
    new.email := old.email;
  end if;
  return new;
end $$;

create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;
revoke execute on function public.sync_profile_email() from public, anon, authenticated;
drop trigger if exists on_auth_user_email on auth.users;
create trigger on_auth_user_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_profile_email();
