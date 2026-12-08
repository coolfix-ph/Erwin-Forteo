-- CoolFix 095: job orders at report ng bawat technician para sa company.
-- Lahat ng booking ng kumpirmadong technician ng company (mula nang kinumpirma sila), kasama ang
-- buong pangalan, cellphone at address ng customer para sa job order. Kailangan muna ang 094.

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
        'svc', b.svc, 'tech_id', b.tech_id, 'tech_name', t.name,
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

revoke execute on function public.company_jobs(timestamptz, timestamptz) from public, anon;
grant execute on function public.company_jobs(timestamptz, timestamptz) to authenticated;
