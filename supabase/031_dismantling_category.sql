-- CoolFix 031: sariling category ang Aircon Dismantling (para madaling makita sa home ng customer).
-- Tinatanggal ang "Dismantling at hauling" sa loob ng Aircon Installation, at idinadagdag ang Aircon Dismantling pagkatapos nito.
-- Ligtas itong patakbuhin nang higit sa isang beses.
update public.settings s set value = (
  with cur as (
    select case when e->>'k' = 'Aircon install'
             then jsonb_set(jsonb_set(e, '{d}', '"Bagong kabit ayon sa brand at HP, bracket at add-ons"'),
                  '{g}', coalesce((select jsonb_agg(g order by gi) from jsonb_array_elements(e->'g') with ordinality y(g, gi) where g->>0 <> 'Dismantling at hauling'), '[]'::jsonb))
             else e end e, ord
    from jsonb_array_elements(s.value) with ordinality x(e, ord) where e->>'k' <> 'Aircon dismantling'),
  pos as (select coalesce(max(ord) filter (where e->>'k' = 'Aircon install'), max(ord) filter (where e->>'k' = 'Aircon repair'), 0) p from cur)
  select jsonb_agg(e order by o)
  from (select e, ord::numeric o from cur
        union all select '{"k": "Aircon dismantling", "m": "Aircon install", "t": "Aircon Dismantling", "d": "Pagtanggal at hauling ng aircon", "n": "Presyo ayon sa uri at laki ng aircon.", "g": [["Dismantling at hauling", [["Window Type (lahat ng HP)", 500], ["Split Type 0.8-3 HP", 2500], ["Floor Standing / Ceiling Cassette 3-5 TR", 4500], ["Hauling ng aircon (ACU) 6 ft pataas", 2000]]]]}'::jsonb, (select p from pos) + 0.5) z
)
where s.key = 'catalog';

-- NC II lang din ang dismantling.
update public.settings set value = '["Aircon Dismantling"]'::jsonb || value
where key = 'nc2_only' and not value ? 'Aircon Dismantling';
