-- CoolFix 121: "Housekeeping/Cleaner" na ang pangalan ng Housekeeping, at NAKA-OFF muna ito at ang Pet Grooming ("Soon to open").
-- Metro Manila at Probinsya. Hindi gagalawin ang mga presyong na-edit mo. Kung wala pa sa listahan ang serbisyo (hindi pa na-run ang 119), idadagdag nang naka-off.
-- Isang beses lang patakbuhin. Kapag inulit matapos mong i-ON sa Admin → Serbisyo, mao-OFF ulit ang dalawa. Huwag na ring i-run ulit ang 119 pagkatapos nito.

update public.settings s set value = (
  select jsonb_agg(case e->>'k'
    when 'Housekeeping' then e || '{"t": "Housekeeping/Cleaner", "off": true}'::jsonb
    when 'Pet grooming' then e || '{"off": true}'::jsonb
    else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord)
) || (
  select coalesce(jsonb_agg(n order by o), '[]'::jsonb)
  from jsonb_array_elements('[{"k":"Housekeeping","t":"Housekeeping/Cleaner","off":true,"d":"Linis ng bahay at condo, sofa, kutson at carpet","n":"Kasama na ang panlinis at gamit ng housekeeper. Presyo kada pagbisita, maliban kung may (kada oras/sqm). Base sa Metro Manila rates.","g":[["General cleaning (regular na linis)",[["Housekeeper kada oras (minimum 4 oras)",350],["Studio o 1BR condo",1200],["2BR condo o apartment",1800],["Bahay, hanggang 3 kwarto",2500],["Malaking bahay, 4 kwarto pataas",3500]]],["Deep cleaning",[["Deep cleaning: studio o 1BR",3000],["Deep cleaning: 2BR",4500],["Deep cleaning: bahay, hanggang 3 kwarto",6500],["Move-in / move-out: studio o 1BR",3500],["Move-in / move-out: 2BR",5000],["Move-in / move-out: bahay, 3 kwarto",7000]]],["Kusina at banyo",[["Kitchen deep cleaning",2500],["Banyo / CR deep cleaning (kada banyo)",1500],["Ref at oven, linis sa loob",1500],["Bintana at salamin",600]]],["Sofa, kutson at carpet",[["Sofa shampoo: 2-seater",1200],["Sofa shampoo: 3-seater",1500],["Sofa shampoo: L-shape",2200],["Kutson / mattress: single",1200],["Kutson / mattress: queen o king",1800],["Carpet shampoo (kada sqm)",300],["Kurtina, linis sa lugar (kada panel)",300]]]]},{"k":"Pet grooming","t":"Pet Grooming","off":true,"d":"Home service na ligo, gupit at linis ng aso at pusa","n":"Home service. Kasama na ang shampoo at gamit ng groomer. Ayon sa timbang ng aso ang presyo. Base sa Metro Manila rates.","g":[["Full grooming · Aso (ligo, blow dry, gupit, nail trim, ear cleaning)",[["Full grooming: small dog (hanggang 5 kg)",750],["Full grooming: medium dog (5-10 kg)",850],["Full grooming: large dog (10-20 kg)",1000],["Full grooming: XL dog (20 kg pataas)",1200]]],["Ligo at blow dry · Aso",[["Ligo at blow dry: small dog (hanggang 5 kg)",450],["Ligo at blow dry: medium dog (5-10 kg)",550],["Ligo at blow dry: large dog (10-20 kg)",750],["Ligo at blow dry: XL dog (20 kg pataas)",900]]],["Pusa",[["Full grooming: pusa",900],["Ligo at blow dry: pusa",650]]],["Add-ons",[["Nail trim",100],["Ear cleaning",100],["Toothbrushing",100],["Medicated / tick at flea bath (dagdag)",200],["Special o breed cut (dagdag)",250],["Dematting: small dog",400],["Dematting: medium dog",600],["Dematting: large o XL dog",800]]]]}]'::jsonb) with ordinality y(n, o)
  where not exists (select 1 from jsonb_array_elements(s.value) z where z->>'k' = n->>'k')
)
where s.key in ('catalog', 'catalog_prov') and jsonb_typeof(s.value) = 'array' and jsonb_array_length(s.value) > 0;

-- Para makita kung pumasok: dapat naka_off = true ang "Housekeeping/Cleaner" at "Pet Grooming" sa bawat listahan.
select s.key as listahan, e->>'t' as serbisyo, coalesce(e->>'off', 'false') as naka_off, jsonb_array_length(e->'g') as grupo
from public.settings s, jsonb_array_elements(s.value) e
where s.key in ('catalog', 'catalog_prov') and e->>'k' in ('Housekeeping', 'Pet grooming');
