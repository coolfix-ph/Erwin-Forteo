-- CoolFix 120: bagong serbisyo na Mechanic (kotse at motor), NAKA-OFF muna ("off": true = "Soon to open").
-- Idinadagdag sa listahan ng presyo ng Metro Manila at Probinsya. Makikita sa Admin → Serbisyo; doon ito i-ON kapag handa na.
-- Ligtas itong patakbuhin nang higit sa isang beses: hindi gagalawin ang Mechanic kung nandoon na (hindi mabubura ang binago mong presyo o on/off).

update public.settings s set value = s.value || '[{"k":"Mechanic","t":"Mechanic","d":"Home service na mekaniko para sa kotse at motor","n":"Labor lang. Hindi kasama ang langis, piyesa, baterya at gulong. Kung may kailangang bilhin, magpapadala muna ng quote ang mekaniko.","off":true,"g":[["Kotse · Check-up at emergency",[["Kotse: check-up / diagnosis",600],["Kotse: OBD computer scan",800],["Kotse: jumpstart (ayaw umandar)",600],["Kotse: palit ng flat na gulong (may spare)",500]]],["Kotse · Maintenance",[["Kotse: change oil at oil filter",600],["Kotse: palit ng baterya",400],["Kotse: palit ng spark plug (4-cylinder)",700],["Kotse: brake cleaning at adjust (4 na gulong)",1200],["Kotse: tune-up (gas, 4-cylinder)",1800]]],["Kotse · Repair",[["Kotse: brake pad replacement (harap)",900],["Kotse: alternator replacement",1800],["Kotse: starter replacement",1800],["Kotse: radiator hose replacement",900],["Kotse: drive belt replacement",900]]],["Motor · Check-up at emergency",[["Motor: check-up / diagnosis",350],["Motor: ayaw umandar, troubleshooting",450],["Motor: vulcanize o palit ng interior",350]]],["Motor · Maintenance",[["Motor: change oil",200],["Motor: tune-up",500],["Motor: CVT cleaning (scooter)",600],["Motor: FI o carburetor cleaning",700],["Motor: palit ng baterya",200]]],["Motor · Repair",[["Motor: brake pad o brake shoe replacement",300],["Motor: chain at sprocket replacement",500],["Motor: clutch lining replacement",900]]]]}]'::jsonb
where s.key in ('catalog', 'catalog_prov') and jsonb_typeof(s.value) = 'array' and jsonb_array_length(s.value) > 0
  and not exists (select 1 from jsonb_array_elements(s.value) e where e->>'k' = 'Mechanic');

-- Para makita kung pumasok: dapat may "Mechanic" at naka_off = true sa bawat listahan.
select s.key as listahan, e->>'t' as serbisyo, coalesce(e->>'off', 'false') as naka_off, jsonb_array_length(e->'g') as grupo
from public.settings s, jsonb_array_elements(s.value) e
where s.key in ('catalog', 'catalog_prov') and e->>'k' = 'Mechanic';
