-- 028: Itemized na quotation.
-- Patakbuhin sa Supabase SQL Editor pagkatapos ng 027. Ligtas itong patakbuhin ulit.
--
-- 1) Kasama na sa request ang bawat serbisyong pinili ng customer, may presyo ayon sa rate guide (lines).
-- 2) Ang technician ay pwedeng magbawas ng presyo kada serbisyo, o alisin ang serbisyo, tapos i-approve.
--    Ang kabuuan ng mga natira ang napagkasunduang presyo na magiging opisyal sa booking.

alter table public.quote_requests add column if not exists lines jsonb not null default '[]'::jsonb;

-- lines: [{ "n": "Aircon Cleaning: Split 1.5 HP", "o": 1600, "p": 1600, "x": false }]
--   n = serbisyo, o = presyo ayon sa rate guide, p = presyo ng technician, x = inalis ng technician
create or replace function public.quote_lines_ok(l jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(l) = 'array' and jsonb_array_length(l) between 1 and 40
     and not exists (
       select 1 from jsonb_array_elements(l) e
        where jsonb_typeof(e->'n') is distinct from 'string' or char_length(e->>'n') not between 1 and 200
           or jsonb_typeof(e->'p') is distinct from 'number' or (e->>'p')::numeric < 0 or (e->>'p')::numeric > 500000
           or (e->>'p')::numeric <> round((e->>'p')::numeric));
$$;

-- Customer: humingi ng quotation, kasama ang itemized na listahan ng serbisyo.
create or replace function public.quote_ask(p_tech uuid, p_items jsonb, p_svc text, p_amt integer, p_note text, p_lines jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare qid bigint; l jsonb;
begin
  if not public.quote_lines_ok(p_lines) then raise exception 'Pumili muna ng serbisyo'; end if;
  qid := public.quote_ask(p_tech, p_items, p_svc, p_amt, p_note);
  select jsonb_agg(jsonb_build_object('n', e->>'n', 'o', (e->>'p')::integer, 'p', (e->>'p')::integer, 'x', false)) into l
    from jsonb_array_elements(p_lines) e;
  update public.quote_requests set lines = l, cat_amt = (select coalesce(sum((e->>'p')::integer), 0) from jsonb_array_elements(l) e) where id = qid;
  return qid;
end $$;

-- Technician: i-approve ang quotation, kasama ang binagong presyo kada serbisyo.
create or replace function public.quote_reply(qid bigint, p_lines jsonb, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare q public.quote_requests; l jsonb; tot integer; s text;
begin
  select * into q from public.quote_requests where id = qid for update;
  if q.id is null or q.tech_id is distinct from auth.uid() then raise exception 'Hindi mo request ito'; end if;
  if q.status not in ('hinihintay', 'may_presyo') then raise exception 'Sarado na ang request na ito'; end if;
  if not public.quote_lines_ok(p_lines) or jsonb_array_length(p_lines) <> jsonb_array_length(q.lines) then
    raise exception 'Luma na ang request. I-refresh ang page';
  end if;
  -- Ang pangalan at orihinal na presyo ay galing sa request; presyo at pag-alis lang ang mula sa technician.
  select jsonb_agg(jsonb_build_object('n', o.v->>'n', 'o', (o.v->>'o')::integer, 'p', (n.v->>'p')::integer,
           'x', coalesce((n.v->>'x')::boolean, false)) order by o.i)
    into l
    from jsonb_array_elements(q.lines) with ordinality o(v, i)
    join jsonb_array_elements(p_lines) with ordinality n(v, i) using (i);
  select coalesce(sum((e->>'p')::integer), 0), string_agg(e->>'n', '; ') into tot, s
    from jsonb_array_elements(l) e where not (e->>'x')::boolean;
  if s is null then raise exception 'Mag-iwan ng kahit isang serbisyo'; end if;
  if tot < 1 then raise exception 'Maglagay ng tamang presyo'; end if;
  update public.quote_requests set lines = l where id = qid;
  perform public.quote_reply(qid, tot, s, p_note);
end $$;

revoke execute on function public.quote_ask(uuid, jsonb, text, integer, text, jsonb), public.quote_reply(bigint, jsonb, text) from public, anon;
grant execute on function public.quote_ask(uuid, jsonb, text, integer, text, jsonb), public.quote_reply(bigint, jsonb, text) to authenticated;
grant execute on function public.quote_lines_ok(jsonb) to authenticated;
