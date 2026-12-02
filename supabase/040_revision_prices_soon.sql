-- CoolFix 040: iisang Check-up / Diagnosis (₱600) sa Aircon Repair at Ref Repair, bagong presyo ng Washing Machine,
-- "Soon to open" sa 7 serbisyo (off: true), at Ladder ₱350. Ligtas itong patakbuhin nang higit sa isang beses.
update public.settings s set value = (
  select jsonb_agg(case
    when e->>'k' = 'Aircon repair' and e#>>'{g,0,0}' = 'Check-up' then jsonb_set(e, '{g,0,1}', '[["Check-up / Diagnosis",600],["Check-up / Diagnosis: 3 TR at ceiling cassette",1000]]')
    when e->>'k' = 'Ref repair' and e#>>'{g,0,0}' = 'Check-up' then jsonb_set(e, '{g,0,1}', '[["Check-up / Diagnosis",600]]')
    when e->>'k' = 'Washing machine' then jsonb_set(e, '{g}', '[["Check-up",[["Check-up / diagnosis",800]]],["Cleaning",[["General cleaning: front load",2500],["General cleaning: top load",4500],["Deep cleaning: top load automatic",2500],["Deep cleaning: front load automatic",3500]]],["Repair at parts",[["Hindi umiikot / hindi nag-spin",1500],["Drain pump repair o replacement",1500],["Belt replacement",900],["Water inlet valve replacement",1500],["Timer / control board repair",2000],["Motor replacement",2000],["Bearing replacement (front load)",7500],["Leak repair",4500],["System reprocess (kasama na ang materials)",5000]]],["Installation at drainage",[["Installation",1000],["Drainage / pipeline declogging (gamit ang declogging machine)",4000]]]]')
    when e->>'k' in ('Civil works','TV repair','Computer repair','Water heater','Cellphone repair','CCTV','Internet') then e || '{"off":true}'
    else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord))
where s.key = 'catalog';

update public.settings s set value = (
  select jsonb_agg(case when e->>'n' ilike 'Ladder%' then e || '{"n":"Ladder (kung wala kayo, magdadala si tech)","p":350}' else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord))
where s.key = 'other_charges';

-- Para makita kung pumasok: 7 ang "off", 600 ang check-up, 800 ang washing machine check-up, 350 ang ladder.
select (select count(*) from jsonb_array_elements((select value from public.settings where key = 'catalog')) e where e->>'off' = 'true') as naka_off,
       (select e#>>'{g,0,1,0,1}' from jsonb_array_elements((select value from public.settings where key = 'catalog')) e where e->>'k' = 'Aircon repair') as aircon_checkup,
       (select e#>>'{g,0,1,0,1}' from jsonb_array_elements((select value from public.settings where key = 'catalog')) e where e->>'k' = 'Washing machine') as wm_checkup,
       (select e->>'p' from jsonb_array_elements((select value from public.settings where key = 'other_charges')) e where e->>'n' ilike 'Ladder%') as ladder;
