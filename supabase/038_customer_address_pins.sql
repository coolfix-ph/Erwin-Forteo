-- 038: Lahat ng customer na may account ay makikita sa mapa ng technician (mga 100 m).
-- Kung walang GPS, ang address nila ang ginagawang pin. Walang time limit.
alter table public.cust_pings add column if not exists src text not null default 'gps';
create or replace function public.cust_addr_pin(la double precision, ln double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and role = 'customer') then return; end if;
  if la is null or ln is null or la not between 4 and 22 or ln not between 115 and 128 then return; end if;
  insert into public.cust_pings (user_id, lat, lng, seen_at, src) values (auth.uid(), round(la::numeric, 3), round(ln::numeric, 3), now(), 'addr')
  on conflict (user_id) do nothing;
end $$;
create or replace function public.admin_cust_pin(u uuid, la double precision, ln double precision) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admin lang'; end if;
  if la is null or ln is null or la not between 4 and 22 or ln not between 115 and 128 then return; end if;
  if not exists (select 1 from public.profiles where id = u and role = 'customer') then return; end if;
  insert into public.cust_pings (user_id, lat, lng, seen_at, src) values (u, round(la::numeric, 3), round(ln::numeric, 3), now(), 'addr')
  on conflict (user_id) do nothing;
end $$;
create or replace function public.admin_unpinned() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from public.profiles p where public.is_admin() and p.role = 'customer' and coalesce(p.addr, '') <> ''
    and not exists (select 1 from public.cust_pings c where c.user_id = p.id);
$$;
create or replace function public.near_customers(la double precision, ln double precision, km double precision default 10)
returns table (lat double precision, lng double precision, n integer, mins integer)
language plpgsql stable security definer set search_path = public as $$
declare r double precision := least(greatest(coalesce(km, 10), 1), 50);
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
    raise exception 'Technician lang ang makakakita nito';
  end if;
  if la is null or ln is null then return; end if;
  return query
    select round(p.lat::numeric, 3)::double precision, round(p.lng::numeric, 3)::double precision,
           count(*)::integer, min(extract(epoch from now() - p.seen_at) / 60)::integer
    from public.cust_pings p
    where p.user_id <> auth.uid()
      and 6371 * 2 * asin(sqrt(power(sin(radians(p.lat - la) / 2), 2)
          + cos(radians(la)) * cos(radians(p.lat)) * power(sin(radians(p.lng - ln) / 2), 2))) <= r
    group by 1, 2
    limit 1000;
end $$;
revoke execute on function public.cust_addr_pin(double precision, double precision), public.admin_cust_pin(uuid, double precision, double precision), public.admin_unpinned() from public, anon;
grant execute on function public.cust_addr_pin(double precision, double precision), public.admin_cust_pin(uuid, double precision, double precision), public.admin_unpinned() to authenticated;
