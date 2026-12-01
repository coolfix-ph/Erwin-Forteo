-- CoolFix 032: tanggalin ang lumang "Dismantling at hauling" sa loob ng Aircon Installation
-- (nasa sariling Aircon Dismantling category na ito). Ligtas itong ulitin.
update public.settings
set value = (
  select jsonb_agg(
    case when e->>'k' = 'Aircon install' then
      jsonb_build_object('k', e->'k', 't', e->'t', 'n', e->'n',
        'd', 'Bagong kabit ayon sa brand at HP, bracket at add-ons',
        'g', (select jsonb_agg(g order by gi) from jsonb_array_elements(e->'g') with ordinality y(g, gi)
              where g->>0 <> 'Dismantling at hauling'))
    else e end
    order by ord)
  from jsonb_array_elements(value) with ordinality x(e, ord)
)
where key = 'catalog';

select e->>'t' as category, jsonb_array_length(e->'g') as groups
from public.settings, jsonb_array_elements(value) e
where key = 'catalog' and e->>'k' like 'Aircon%';
