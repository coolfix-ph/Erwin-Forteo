-- CoolFix 103: mapa ng company, may profile picture ng technician at kung kailan huling na-update ang lokasyon niya.
-- profiles.loc_at: kusang nilalagyan ng oras tuwing nagbabago ang lat/lng. Ligtas patakbuhin ulit. Kailangan muna ang 096.

alter table public.profiles add column if not exists loc_at timestamptz;

create or replace function public.set_loc_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.lat is distinct from old.lat or new.lng is distinct from old.lng then new.loc_at := now(); end if;
  return new;
end $$;
drop trigger if exists set_loc_at on public.profiles;
create trigger set_loc_at before update of lat, lng on public.profiles for each row execute function public.set_loc_at();

create or replace function public.company_map() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t jsonb;
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  t := coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'online', p.online, 'lat', p.lat, 'lng', p.lng, 'avatar', p.avatar, 'loc_at', p.loc_at) order by p.name)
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
