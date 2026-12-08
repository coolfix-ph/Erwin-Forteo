-- CoolFix 096: mapa ng company. Lokasyon ng mga kumpirmadong technician nila (profiles.lat/lng, live habang
-- Online o papunta sa customer), ang mga aktibong booking nila (lokasyon ng customer), at ang mga customer na
-- malapit (tinatayang lugar lang, ~100 m na grid, walang pangalan o address; pareho ng near_customers ng technician).

create or replace function public.company_map() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t jsonb;
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  t := coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'online', p.online, 'lat', p.lat, 'lng', p.lng) order by p.name)
    from public.profiles p where p.company_id = auth.uid() and p.company_ok and p.role = 'technician'), '[]'::jsonb);
  return jsonb_build_object('techs', t,
    'trips', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'status', b.status, 'tech_id', b.tech_id,
        'cust_name', b.cust_name, 'address', b.address, 'lat', b.cust_lat, 'lng', b.cust_lng) order by b.created_at desc)
      from public.bookings b join public.profiles p on p.id = b.tech_id
      where p.company_id = auth.uid() and p.company_ok and p.role = 'technician' and b.created_at >= p.company_since
        and b.status in ('Bago', 'Tinanggap', 'Papunta na', 'Dumating na')), '[]'::jsonb),
    -- Customer na nakita nitong huling 30 araw sa loob ng 30 km ng kahit isang technician na may lokasyon.
    'near', coalesce((select jsonb_agg(jsonb_build_object('lat', la, 'lng', ln, 'n', n, 'mins', mins)) from (
      select round(c.lat::numeric, 3)::double precision la, round(c.lng::numeric, 3)::double precision ln,
             count(*)::integer n, min(extract(epoch from now() - c.seen_at) / 60)::integer mins
      from public.cust_pings c
      where c.seen_at > now() - interval '30 days' and exists (
        select 1 from jsonb_array_elements(t) x where x->>'lat' is not null
          and 6371 * 2 * asin(sqrt(power(sin(radians(c.lat - (x->>'lat')::float8) / 2), 2)
            + cos(radians((x->>'lat')::float8)) * cos(radians(c.lat)) * power(sin(radians(c.lng - (x->>'lng')::float8) / 2), 2))) <= 30)
      group by 1, 2 limit 3000) q), '[]'::jsonb));
end $$;

revoke execute on function public.company_map() from public, anon;
grant execute on function public.company_map() to authenticated;
