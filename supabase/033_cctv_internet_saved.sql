-- CoolFix 033: CCTV Technician at Internet Technician na serbisyo, at naka-save na technician ng customer.
-- Ligtas itong patakbuhin nang higit sa isang beses.

-- 1) Dalawang bagong category sa dulo ng listahan (tinatanggal muna ang luma para walang madoble).
update public.settings s set value = (
  select coalesce(jsonb_agg(e order by ord), '[]'::jsonb)
  from jsonb_array_elements(s.value) with ordinality x(e, ord)
  where e->>'k' not in ('CCTV', 'Internet')
) || '[
  {"k": "CCTV", "t": "CCTV Technician", "d": "Install, repair at remote viewing ng CCTV", "n": "Labor lang, maliban sa package na may kasamang gamit. Hiwalay ang camera, cable at materyales kung hindi package. Base sa Metro Manila rates.",
   "g": [["Mga serbisyo", [
     ["Ocular / site inspection", 500],
     ["Labor-only install (kada camera)", 800],
     ["Concealed wiring / chipping ng concrete wall (kada camera)", 2500],
     ["4-camera wired system install (labor)", 3000],
     ["4-camera package, supply at install (DVR, 1TB, mobile view)", 15000],
     ["Pagdagdag o paglipat ng camera (kada camera)", 800],
     ["HDD install / upgrade", 500],
     ["Mobile app / remote viewing setup", 500],
     ["Repair at troubleshooting (walang video, offline sa app, sirang adapter)", 800],
     ["Preventive maintenance (linis ng lens, check ng recording)", 1000]]]]},
  {"k": "Internet", "t": "Internet Technician", "d": "WiFi, router, mesh, LAN cabling at network", "n": "Labor lang. Hindi kasama ang router, cable at materyales. Base sa Metro Manila rates.",
   "g": [["Mga serbisyo", [
     ["Home service / troubleshooting visit (mabagal o putol-putol na internet)", 300],
     ["Router o modem setup at configuration", 300],
     ["Mesh o WiFi extender setup", 500],
     ["UTP / LAN cabling (kada drop)", 250],
     ["Access point install (kada unit)", 500],
     ["Piso WiFi setup", 1500],
     ["Small office network (switch, printer sharing)", 3000]]]]}
]'::jsonb
where s.key = 'catalog';

-- 2) Naka-save na technician (para ma-book ulit ng customer ang paborito niya).
create table if not exists public.saved_techs (
  customer_id uuid not null references public.profiles(id) on delete cascade,
  tech_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, tech_id)
);
alter table public.saved_techs enable row level security;
revoke all on public.saved_techs from public, anon, authenticated;
grant select, insert, delete on public.saved_techs to authenticated;
drop policy if exists "own saved techs" on public.saved_techs;
create policy "own saved techs" on public.saved_techs for all to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid() and exists (select 1 from public.profiles p where p.id = tech_id and p.role = 'technician'));

-- Para makita mo kung pumasok: dapat 2 ang lumabas na bagong category at true ang saved_techs.
select (select count(*) from jsonb_array_elements((select value from public.settings where key = 'catalog')) e where e->>'k' in ('CCTV', 'Internet')) as bagong_category,
       to_regclass('public.saved_techs') is not null as saved_techs;
