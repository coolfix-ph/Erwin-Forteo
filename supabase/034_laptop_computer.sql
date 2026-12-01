-- CoolFix 034: "Computer Technician" -> "Laptop/Computer Repair" (pangalan lang; pareho ang mga serbisyo at presyo).
-- Ligtas itong patakbuhin nang higit sa isang beses.
update public.settings s set value = (
  select jsonb_agg(case when e->>'k' = 'Computer repair' then jsonb_set(e, '{t}', '"Laptop/Computer Repair"') else e end order by ord)
  from jsonb_array_elements(s.value) with ordinality x(e, ord)
)
where s.key = 'catalog';

-- Para makita mo kung pumasok: dapat "Laptop/Computer Repair" ang lumabas.
select e->>'t' as pangalan from jsonb_array_elements((select value from public.settings where key = 'catalog')) e where e->>'k' = 'Computer repair';
