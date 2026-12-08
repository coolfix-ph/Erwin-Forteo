-- CoolFix 106: Endorsement ng customer mula sa company papunta sa technician nila.
-- Kapag may customer na nag-inquire sa company (tawag, Facebook, walk-in) o nag-book sa isa sa mga technician nila,
-- pwedeng i-endorse (i-forward) ng company ang detalye ng customer at ang trabaho sa technician na pupunta.
-- Makikita ito ng technician sa bagong "Endorsements" sa dashboard nila, may notification.
--
-- HINDI nito inililipat ang booking sa app (pareho pa rin ang technician, bayad, commission at wallet ng booking).
-- Hiwalay na listahan ito para malaman ng technician kung sino ang pupuntahan at kung saan.
-- Kumpirmadong technician lang ng company (company_ok) ang pwedeng ma-endorse-an. Kapag natanggal ang technician
-- sa company, hindi na niya makikita ang mga endorsement nito.
-- Ligtas patakbuhin ulit. Kailangan muna ang 018_company_site.sql at 017_engagement.sql (cf_push).

create table if not exists public.endorsements (
  id bigint generated always as identity primary key,
  code text generated always as ('EN-' || (1000 + id)::text) stored,
  company_id uuid not null references public.companies(id) on delete cascade,
  tech_id uuid not null references public.profiles(id) on delete cascade,
  booking_id bigint references public.bookings(id) on delete set null,   -- kung galing sa booking
  source text not null default 'inquiry' check (source in ('inquiry', 'booking')),
  cust_name text not null check (char_length(cust_name) between 2 and 80),
  cust_phone text not null default '' check (char_length(cust_phone) <= 20),
  address text not null check (char_length(address) between 5 and 300),
  svc text not null check (char_length(svc) between 2 and 500),
  sched_at timestamptz,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'Bago' check (status in ('Bago', 'Tinanggap', 'Papunta na', 'Natapos', 'Hindi kaya', 'Binawi')),
  tech_note text not null default '' check (char_length(tech_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists endorsements_co on public.endorsements (company_id, created_at desc);
create index if not exists endorsements_tech on public.endorsements (tech_id, created_at desc);

alter table public.endorsements enable row level security;
drop policy if exists "endorse read" on public.endorsements;
create policy "endorse read" on public.endorsements for select to authenticated using (
  company_id = auth.uid() or public.is_admin()
  or (tech_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.company_id = endorsements.company_id and p.company_ok))
);
-- Sa RPC lang ang paggawa at pagbago.
revoke all on public.endorsements from anon;
revoke insert, update, delete, truncate, trigger, references on public.endorsements from authenticated;
grant select on public.endorsements to authenticated;

-- Company: i-endorse ang customer sa technician. Kung may p_booking, kinukuha sa booking ang kulang na detalye.
create or replace function public.company_endorse(p_tech uuid, p_booking bigint, p_name text, p_phone text, p_addr text,
  p_svc text, p_sched timestamptz, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare co public.companies; t public.profiles; b public.bookings; e public.endorsements;
  nm text := btrim(coalesce(p_name, '')); ph text := btrim(coalesce(p_phone, '')); ad text := btrim(coalesce(p_addr, ''));
  sv text := btrim(coalesce(p_svc, '')); nt text := btrim(coalesce(p_note, '')); sc timestamptz := p_sched;
begin
  select * into co from public.companies where id = auth.uid();
  if co.id is null then raise exception 'Hindi company account ito'; end if;
  select * into t from public.profiles where id = p_tech and company_id = co.id and company_ok and role = 'technician';
  if t.id is null then raise exception 'Pumili ng kumpirmadong technician ng company mo'; end if;
  if coalesce(t.acct_status, 'active') = 'banned' then raise exception 'Naka-ban ang technician na ito'; end if;
  if p_booking is not null then
    select bk.* into b from public.bookings bk join public.profiles bt on bt.id = bk.tech_id
      where bk.id = p_booking and bt.company_id = co.id and bt.company_ok and bk.created_at >= bt.company_since;
    if b.id is null then raise exception 'Wala ang booking na ito sa company mo'; end if;
    if nm = '' then nm := b.cust_name; end if;
    if ph = '' then ph := coalesce((select phone from public.profiles where id = b.customer_id), ''); end if;
    if ad = '' then ad := b.address; end if;
    if sv = '' then sv := b.svc; end if;
    if sc is null then sc := b.sched_at; end if;
    if nt = '' then nt := coalesce(b.cust_note, ''); end if;
  end if;
  if char_length(nm) < 2 or char_length(nm) > 80 then raise exception 'Ilagay ang pangalan ng customer'; end if;
  if ph <> '' and ph !~ '^\+?[0-9 ()-]{7,20}$' then raise exception 'Mali ang cellphone number ng customer'; end if;
  if char_length(ad) < 5 or char_length(ad) > 300 then raise exception 'Ilagay ang address ng customer'; end if;
  if char_length(sv) < 2 then raise exception 'Ilagay ang serbisyo o problema'; end if;
  if (select count(*) from public.endorsements where company_id = co.id and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Masyadong maraming endorsement ngayong araw';
  end if;
  insert into public.endorsements (company_id, tech_id, booking_id, source, cust_name, cust_phone, address, svc, sched_at, note)
  values (co.id, t.id, b.id, case when b.id is null then 'inquiry' else 'booking' end, nm, ph, ad, left(sv, 500), sc, left(nt, 500))
  returning * into e;
  perform public.cf_push(t.id, 'Endorsement mula sa ' || co.name, e.cust_name || ' · ' || left(e.svc, 80), './', 'en');
  return to_jsonb(e);
end $$;

-- Company: bawiin ang endorsement (hal. nag-cancel ang customer o ibang technician na ang pupunta).
create or replace function public.company_endorse_cancel(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare e public.endorsements;
begin
  select * into e from public.endorsements where id = p_id and company_id = auth.uid() for update;
  if e.id is null then raise exception 'Wala ang endorsement na ito'; end if;
  if e.status not in ('Bago', 'Tinanggap', 'Papunta na') then raise exception 'Tapos o sarado na ang endorsement na ito'; end if;
  update public.endorsements set status = 'Binawi', updated_at = now() where id = e.id;
  perform public.cf_push(e.tech_id, 'Binawi ng company ang endorsement ' || e.code, e.cust_name || ' · hindi mo na kailangang puntahan', './', 'en');
end $$;

-- Technician: sagot sa endorsement. Bago → Tinanggap → Papunta na → Natapos. "Hindi kaya" kahit kailan bago matapos, may dahilan.
create or replace function public.tech_endorse_set(p_id bigint, p_status text, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare e public.endorsements; n text := btrim(coalesce(p_note, '')); nm text;
begin
  select en.* into e from public.endorsements en join public.profiles p on p.id = auth.uid()
    where en.id = p_id and en.tech_id = auth.uid() and p.company_id = en.company_id and p.company_ok for update of en;
  if e.id is null then raise exception 'Wala ang endorsement na ito'; end if;
  if not ((e.status = 'Bago' and p_status in ('Tinanggap', 'Papunta na', 'Hindi kaya'))
       or (e.status = 'Tinanggap' and p_status in ('Papunta na', 'Hindi kaya'))
       or (e.status = 'Papunta na' and p_status in ('Natapos', 'Hindi kaya'))) then
    raise exception 'Hindi na mapapalitan ang status ng endorsement na ito';
  end if;
  if p_status = 'Hindi kaya' and char_length(n) < 3 then raise exception 'Ilagay ang dahilan'; end if;
  update public.endorsements set status = p_status, tech_note = case when p_status = 'Hindi kaya' then left(n, 300) else tech_note end,
    updated_at = now() where id = e.id;
  select name into nm from public.profiles where id = auth.uid();
  perform public.cf_push(e.company_id,
    case p_status when 'Tinanggap' then 'Tinanggap ni ' || nm || ' ang endorsement'
                  when 'Papunta na' then 'Papunta na si ' || nm || ' kay ' || e.cust_name
                  when 'Natapos' then 'Tapos na ang trabaho ni ' || nm
                  else 'Hindi kaya ni ' || nm || ' ang endorsement' end,
    e.code || ' · ' || e.cust_name || case when p_status = 'Hindi kaya' then ' · ' || n else '' end, './', 'en');
end $$;

revoke execute on function public.company_endorse(uuid, bigint, text, text, text, text, timestamptz, text),
  public.company_endorse_cancel(bigint), public.tech_endorse_set(bigint, text, text) from public, anon;
grant execute on function public.company_endorse(uuid, bigint, text, text, text, text, timestamptz, text),
  public.company_endorse_cancel(bigint), public.tech_endorse_set(bigint, text, text) to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.endorsements; exception when others then null; end;
end $$;

-- Para makita mo kung pumasok: dapat true lahat.
select to_regclass('public.endorsements') is not null as endorsements_table,
  to_regprocedure('public.company_endorse(uuid,bigint,text,text,text,text,timestamptz,text)') is not null as company_endorse,
  to_regprocedure('public.tech_endorse_set(bigint,text,text)') is not null as tech_endorse_set;
