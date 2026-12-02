-- 037: Mapa ng customer sa tech dashboard: pin sa huling alam na lokasyon (mga 100 m, naka-round sa 3 decimal),
-- hindi na lang sa huling 60 minuto (hanggang 30 araw).
create or replace function public.near_customers(la double precision, ln double precision, km double precision default 10)
returns table (lat double precision, lng double precision, n integer, mins integer)
language plpgsql stable security definer set search_path = public as $$
declare r double precision := least(greatest(coalesce(km, 10), 1), 25);
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
    raise exception 'Technician lang ang makakakita nito';
  end if;
  if la is null or ln is null then return; end if;
  return query
    select round(p.lat::numeric, 3)::double precision, round(p.lng::numeric, 3)::double precision,
           count(*)::integer, min(extract(epoch from now() - p.seen_at) / 60)::integer
    from public.cust_pings p
    where p.seen_at > now() - interval '30 days' and p.user_id <> auth.uid()
      and 6371 * 2 * asin(sqrt(power(sin(radians(p.lat - la) / 2), 2)
          + cos(radians(la)) * cos(radians(p.lat)) * power(sin(radians(p.lng - ln) / 2), 2))) <= r
    group by 1, 2
    limit 500;
end $$;
