-- CoolFix 043: Freon charging (walang warranty) sa Aircon Repair.
-- 1HP hanggang 1.5HP: ₱1,500. 2HP pataas: ₱1,000 bawat kilo, aktwal na kilo ang ilalagay ng technician ("kg").
-- Ligtas itong patakbuhin nang higit sa isang beses.
update public.settings s set value = (
  select jsonb_agg(case when e->>'k' = 'Aircon repair' then jsonb_set(e, '{g}', (
    select coalesce(jsonb_agg(g order by o), '[]'::jsonb) from jsonb_array_elements(e->'g') with ordinality y(g, o)
    where g->>0 <> 'Freon charging (walang warranty)') || '[["Freon charging (walang warranty)", [["Freon charging 1-1.5 HP", 1500], ["Freon charging 2 HP pataas, bawat kilo", 1000, "kg"]]]]'::jsonb)
  else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord))
where s.key = 'catalog';

-- Tsek: dapat 1500 at 1000 (kg).
select g->1 as freon from jsonb_array_elements((select value from public.settings where key = 'catalog')) e, jsonb_array_elements(e->'g') g
where e->>'k' = 'Aircon repair' and g->>0 = 'Freon charging (walang warranty)';
