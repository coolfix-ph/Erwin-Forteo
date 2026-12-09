-- CoolFix 114: booking sa company ("I-book sa [company]") — sa company muna papasok, saka nila ipapasa sa technician.
-- bookings.co_hold = id ng company habang hindi pa naipapasa. Habang may co_hold:
--   * hindi ito nakikita o nagagalaw ng technician (RLS), at walang abiso sa kanya;
--   * may abiso ang company, at nasa Job orders nila na may "Ipasa sa technician";
--   * company_forward(): pipili ang company ng technician nila; doon lang ito mapupunta sa technician (status Bago pa rin).
-- tech_id sa simula = pinakamalapit na technician ng company (para tama ang presyo at mga patakaran sa pag-book).
-- Ligtas patakbuhin ulit.

alter table public.bookings add column if not exists co_hold uuid references public.companies(id);

-- Tamang company lang: aprubado, at kumpirmadong technician nila ang tech_id. Hindi mababago maliban sa company_forward.
create or replace function public.co_hold_chk() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.co_hold is distinct from old.co_hold and coalesce(current_setting('coolfix.cofwd', true), '') <> '1' and not public.is_admin() then
      raise exception 'Bawal baguhin ang detalye ng booking';
    end if;
    return new;
  end if;
  if new.co_hold is not null and not exists (
       select 1 from public.profiles p join public.companies c on c.id = p.company_id
        where p.id = new.tech_id and p.company_id = new.co_hold and p.company_ok and c.status = 'aprubado') then
    raise exception 'Hindi ma-book ang company na ito. Pumili ng iba';
  end if;
  return new;
end $$;
revoke execute on function public.co_hold_chk() from public, anon, authenticated;
drop trigger if exists bookings_co_hold on public.bookings;
create trigger bookings_co_hold before insert or update of co_hold on public.bookings for each row execute function public.co_hold_chk();

-- Technician: hindi nakikita ang booking na hawak pa ng company.
drop policy if exists "bookings read" on public.bookings;
create policy "bookings read" on public.bookings for select
  using (customer_id = auth.uid() or (tech_id = auth.uid() and co_hold is null) or public.is_admin());
drop policy if exists "bookings update" on public.bookings;
create policy "bookings update" on public.bookings for update
  using (customer_id = auth.uid() or (tech_id = auth.uid() and co_hold is null) or public.is_admin());

-- Maliliit na ayos sa dating functions (binabasa ang kasalukuyang bersyon at pinapalitan ang isang linya).
do $$
declare f record; d text;
begin
  for f in select * from (values
    ('guard_booking',
     'if public.is_admin() then new.updated_at := now(); return new; end if;',
     'if public.is_admin() or coalesce(current_setting(''coolfix.cofwd'', true), '''') = ''1'' then new.updated_at := now(); return new; end if;'),
    ('lock_booking',
     'if auth.uid() is null or public.is_admin() then return new; end if;',
     'if auth.uid() is null or public.is_admin() or coalesce(current_setting(''coolfix.cofwd'', true), '''') = ''1'' then return new; end if;'),
    ('after_booking',
     E'if tg_op = ''INSERT'' then\n    perform public.cf_push(new.tech_id,',
     E'if tg_op = ''INSERT'' and new.co_hold is not null then\n    perform public.cf_push(new.co_hold, ''Bagong booking mula kay '' || nm, new.svc || '' · '' || public.cf_when(new.sched_at) || '' · Ipasa sa technician mo sa Job orders'', u, ''b'' || new.id);\n    return null;\n  end if;\n  if tg_op = ''INSERT'' then\n    perform public.cf_push(new.tech_id,'),
    ('after_booking',
     'elsif new.status = ''Kinansela'' then perform public.cf_push(new.tech_id,',
     'elsif new.status = ''Kinansela'' then perform public.cf_push(coalesce(old.co_hold, new.tech_id),'),
    ('cf_tick',
     'where status in (''Bago'', ''Tinanggap'') and sched_at between',
     'where status in (''Bago'', ''Tinanggap'') and co_hold is null and sched_at between')
  ) v(fn, a, b) loop
    d := pg_get_functiondef(('public.' || f.fn)::regproc);
    if position(f.b in d) > 0 then continue; end if;
    if position(f.a in d) = 0 then raise exception '114: hindi makita ang papalitan sa %', f.fn; end if;
    execute replace(d, f.a, f.b);
  end loop;
end $$;

-- Ipasa ng company ang booking sa isang kumpirmadong technician nila.
create or replace function public.company_forward(p_id bigint, p_tech uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bookings; t public.profiles; cn text;
begin
  select * into b from public.bookings where id = p_id for update;
  if b.id is null or b.co_hold is distinct from auth.uid() then raise exception 'Wala ang booking na ito'; end if;
  if b.status <> 'Bago' then raise exception 'Hindi na ito maipapasa (%)', b.status; end if;
  select * into t from public.profiles where id = p_tech and role = 'technician' and company_id = auth.uid() and company_ok;
  if t.id is null then raise exception 'Pumili ng kumpirmadong technician mo'; end if;
  if t.acct_status <> 'active' then raise exception 'Naka-pause o naka-ban ang account ni %', t.name; end if;
  select name into cn from public.companies where id = auth.uid();
  perform set_config('coolfix.cofwd', '1', true);
  update public.bookings set tech_id = t.id, tech_name = t.name, co_hold = null where id = p_id;
  perform set_config('coolfix.cofwd', '', true);
  perform public.cf_push(t.id, 'Bagong booking mula sa ' || cn, public.cf_first(b.cust_name) || ' · ' || b.svc || ' · ' || public.cf_when(b.sched_at), './#b=' || b.id, 'b' || b.id);
  perform public.cf_push(b.customer_id, 'Naipasa ng ' || cn || ' ang booking mo', 'Technician: ' || t.name || ' · hinihintay ang sagot niya', './#b=' || b.id, 'b' || b.id);
end $$;
revoke execute on function public.company_forward(bigint, uuid) from public, anon;
grant execute on function public.company_forward(bigint, uuid) to authenticated;

-- Job orders: kasama ang hawak pa ng company (co_hold).
create or replace function public.company_jobs(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'Pumili ng petsa (hanggang isang taon)';
  end if;
  return coalesce((
    select jsonb_agg(j order by j->>'created_at' desc) from (
      select jsonb_build_object(
        'id', b.id, 'code', b.code, 'status', b.status, 'created_at', b.created_at, 'sched_at', b.sched_at, 'done_at', b.done_at,
        'svc', b.svc, 'tech_id', b.tech_id, 'tech_name', t.name, 'co_hold', b.co_hold is not null,
        'cust_name', b.cust_name, 'cust_phone', coalesce(nullif(c.phone, ''), ''), 'address', b.address,
        'site', b.site, 'pmo', b.pmo, 'cust_note', b.cust_note, 'region', b.region,
        'amt', b.amt, 'final_amt', b.final_amt, 'booking_fee', b.booking_fee, 'discount', b.discount,
        'parts_amt', b.parts_amt, 'commission', b.commission, 'rating', b.rating, 'review', b.review,
        'warranty', b.warranty_of is not null, 'warranty_until', b.warranty_until, 'tech_cancel_note', b.tech_cancel_note) j
      from public.bookings b
      join public.profiles t on t.id = b.tech_id
      left join public.profiles c on c.id = b.customer_id
      where t.company_id = auth.uid() and t.company_ok and t.role = 'technician'
        and b.created_at >= t.company_since and b.created_at >= p_from and b.created_at < p_to
      order by b.created_at desc limit 2000) x), '[]'::jsonb);
end $$;
