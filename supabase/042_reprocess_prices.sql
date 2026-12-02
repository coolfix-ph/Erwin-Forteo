-- CoolFix 042: bagong RE-PROCESS prices sa Aircon Repair (pinapalitan ang lumang "Reprocess / refrigerant charging").
-- Ligtas itong patakbuhin nang higit sa isang beses.
update public.settings s set value = (
  select jsonb_agg(case when e->>'k' = 'Aircon repair' then jsonb_set(e, '{g}', (
    select coalesce(jsonb_agg(g order by o), '[]'::jsonb) from jsonb_array_elements(e->'g') with ordinality y(g, o)
    where g->>0 not in ('Reprocess / refrigerant charging') and g->>0 not like 'Re-process%') || '[
    ["Re-process · Window type (non-inverter at inverter)", [["Re-process Window 0.5 HP", 4500], ["Re-process Window 1.0 HP", 4500], ["Re-process Window 1.5 HP", 4500], ["Re-process Window 2.0 HP", 5000], ["Re-process Window 2.5 HP", 5500]]],
    ["Re-process · Split type", [["Re-process Split 1.0 HP", 5500], ["Re-process Split 1.5 HP", 5500], ["Re-process Split 2.0 HP", 6000], ["Re-process Split 2.5 HP", 6500]]],
    ["Re-process · Floor standing at cassette", [["Re-process Floor Standing", 10500], ["Re-process Ceiling Cassette", 10500]]]]'::jsonb)
  else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord))
where s.key = 'catalog';

-- Tsek: dapat lumabas ang 3 Re-process group.
select g->>0 as grupo, jsonb_array_length(g->1) as dami
from jsonb_array_elements((select value from public.settings where key = 'catalog')) e, jsonb_array_elements(e->'g') g
where e->>'k' = 'Aircon repair';
