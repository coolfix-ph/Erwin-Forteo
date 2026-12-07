-- 050: Banned / paused na technician at mas mahigpit na sign-up ng technician (revision #3 at #12).
-- Patakbuhin sa SQL Editor pagkatapos ng 045. Ligtas patakbuhin ulit.
--
-- Buod:
--  * profiles.acct_status: 'active' | 'paused' (kulang ang requirements) | 'banned' (may ginawang hindi maganda).
--    Ang admin lang ang nakakapagpalit nito (Ban / Pause / Reactivate sa admin dashboard).
--  * Kapag na-ban o na-pause, itinatabi ang pagkakakilanlan niya sa blocked_identities: pangalan, email,
--    cellphone, ID number, NC II / certificate number at fingerprint (SHA-256) ng mga in-upload na file
--    (Valid ID, NC II, COE at iba pang certificate). Naiiwan ito kahit burahin ang account.
--  * Bagong technician sign-up na tugma sa alinman diyan: hindi makakagawa ng account.
--  * Kailangan na ang ID type at ID number sa sign-up ng technician, at bawal ang parehong ID number
--    sa dalawang account. Sinusuri din ng server ang pangalan (buong pangalan, letra lang).
--  * Paused o banned: hindi makakapag-online at hindi mabu-book.
--
-- Tandaan: hindi kayang patunayan ng app na totoo ang isang ID. Ang awtomatikong check ay ang format,
-- ang duplicate, at ang tugma sa listahan ng blocked. Ang paghahambing ng pangalan sa litrato ng ID ay
-- ginagawa pa rin ng admin sa Requirements.
--
-- Contact na ipinapakita sa naka-ban/pause: settings.support_email at settings.support_fb. Ilagay ang
-- sariling email at link ng Facebook page, hal.:
--   update public.settings set value = to_jsonb('EMAIL-NG-COOLFIX'::text) where key = 'support_email';
--   update public.settings set value = to_jsonb('https://facebook.com/PAGE-NG-COOLFIX'::text) where key = 'support_fb';
insert into public.settings (key, value) values ('support_email', '""'::jsonb), ('support_fb', '""'::jsonb)
on conflict (key) do nothing;

-- 1) Mga bagong column ------------------------------------------------------------
alter table public.profiles add column if not exists acct_status text not null default 'active';
alter table public.profiles add column if not exists acct_note text not null default '';
alter table public.profiles add column if not exists id_type text not null default '';
alter table public.profiles add column if not exists id_no text not null default '';
alter table public.profiles add column if not exists cert_no text not null default '';
alter table public.profiles drop constraint if exists profiles_acct_status_ok;
alter table public.profiles add constraint profiles_acct_status_ok check (acct_status in ('active', 'paused', 'banned'));
alter table public.profiles drop constraint if exists profiles_idno_len;
alter table public.profiles add constraint profiles_idno_len check (char_length(id_no) <= 40 and char_length(cert_no) <= 40 and char_length(id_type) <= 40 and char_length(acct_note) <= 500);
alter table public.tech_certs add column if not exists sha text not null default '';

-- Normalized na anyo para sa paghahambing
create or replace function public.cf_nname(x text) returns text language sql immutable as $$
  select btrim(regexp_replace(lower(coalesce(x, '')), '[^a-zñ]+', ' ', 'g'))
$$;
create or replace function public.cf_nphone(x text) returns text language sql immutable as $$
  select right(regexp_replace(coalesce(x, ''), '\D', '', 'g'), 10)
$$;
create or replace function public.cf_nid(x text) returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(x, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Iisang ID number lang kada technician account
create unique index if not exists profiles_tech_id_no_uq on public.profiles (public.cf_nid(id_no))
  where role = 'technician' and id_no <> '';

-- 2) Listahan ng blocked na pagkakakilanlan ----------------------------------------
create table if not exists public.blocked_identities (
  id bigint generated always as identity primary key,
  profile_id uuid not null,
  kind text not null check (kind in ('name', 'email', 'phone', 'id_no', 'cert_no', 'sha')),
  val text not null,
  status text not null check (status in ('paused', 'banned')),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (profile_id, kind, val)
);
create index if not exists blocked_identities_val on public.blocked_identities (kind, val);
alter table public.blocked_identities enable row level security;
drop policy if exists "blocked admin" on public.blocked_identities;
create policy "blocked admin" on public.blocked_identities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.blocked_identities from anon;

-- Mga fingerprint ng file ng isang technician (Valid ID, NC II, iba pang certificate)
create or replace function public.cf_tech_shas(p uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct s) filter (where s ~ '^[0-9a-f]{64}$'), '{}') from (
    select d.value->>'sha' s from public.profiles pr, jsonb_each(coalesce(pr.docs, '{}'::jsonb)) d
     where pr.id = p and jsonb_typeof(d.value) = 'object'
    union all select sha from public.tech_certs where tech_id = p
  ) x
$$;

-- Itabi ang pagkakakilanlan ng technician na na-ban o na-pause
create or replace function public.cf_snap_identity(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.profiles; s text;
begin
  select * into r from public.profiles where id = p;
  if r.id is null or r.acct_status not in ('paused', 'banned') then return; end if;
  delete from public.blocked_identities where profile_id = p;
  insert into public.blocked_identities (profile_id, kind, val, status, note)
  select p, k, v, r.acct_status, r.acct_note from (values
    ('name', public.cf_nname(r.name)), ('email', lower(btrim(coalesce(r.email, '')))),
    ('phone', public.cf_nphone(r.phone)), ('id_no', public.cf_nid(r.id_no)), ('cert_no', public.cf_nid(r.cert_no))) t(k, v)
  where v <> '' and (k <> 'name' or position(' ' in v) > 0) and (k <> 'phone' or length(v) = 10)
  on conflict (profile_id, kind, val) do update set status = excluded.status, note = excluded.note;
  foreach s in array public.cf_tech_shas(p) loop
    insert into public.blocked_identities (profile_id, kind, val, status, note) values (p, 'sha', s, r.acct_status, r.acct_note)
    on conflict (profile_id, kind, val) do update set status = excluded.status, note = excluded.note;
  end loop;
end $$;

-- Tugma ba sa blocked? Ibinabalik ang 'banned', 'paused' o ''. (Hindi isinasama ang sariling account.)
create or replace function public.cf_blocked_match(p_name text, p_email text, p_phone text, p_id_no text, p_cert_no text, p_shas text[], p_self uuid default null)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case when count(*) = 0 then '' when bool_or(status = 'banned') then 'banned' else 'paused' end
      from public.blocked_identities b
     where (p_self is null or b.profile_id <> p_self) and (
           (b.kind = 'name' and b.val = public.cf_nname(p_name) and position(' ' in public.cf_nname(p_name)) > 0)
        or (b.kind = 'email' and b.val = lower(btrim(coalesce(p_email, ''))))
        or (b.kind = 'phone' and length(public.cf_nphone(p_phone)) = 10 and b.val = public.cf_nphone(p_phone))
        or (b.kind = 'id_no' and public.cf_nid(p_id_no) <> '' and b.val = public.cf_nid(p_id_no))
        or (b.kind = 'cert_no' and public.cf_nid(p_cert_no) <> '' and b.val = public.cf_nid(p_cert_no))
        or (b.kind = 'sha' and b.val = any (coalesce(p_shas, '{}'))))
  ), '')
$$;
revoke execute on function public.cf_blocked_match(text, text, text, text, text, text[], uuid) from public, anon, authenticated;

-- 3) Check bago mag-sign up (tinatawag ng app para sa malinaw na mensahe). Walang ibinabalik na detalye
--    ng ibang account, status lang: '' ok, 'banned', 'paused', 'dup_id' (may account na ang ID number na ito),
--    'bad_name' (hindi buong pangalan).
create or replace function public.signup_check(p_name text, p_email text, p_phone text, p_id_no text default '', p_cert_no text default '', p_shas text[] default '{}')
returns text language plpgsql stable security definer set search_path = public as $$
declare m text;
begin
  if public.cf_name_bad(p_name) then return 'bad_name'; end if;
  m := public.cf_blocked_match(p_name, p_email, p_phone, p_id_no, p_cert_no, array(select x from unnest(coalesce(p_shas, '{}')) x where x ~ '^[0-9a-f]{64}$'));
  if m <> '' then return m; end if;
  if public.cf_nid(p_id_no) <> '' and exists (select 1 from public.profiles where role = 'technician' and id_no <> '' and public.cf_nid(id_no) = public.cf_nid(p_id_no)) then
    return 'dup_id';
  end if;
  return '';
end $$;

-- Pangalang halatang hindi totoo: kulang (isang salita lang), may numero o simbolo, o mga test na pangalan.
create or replace function public.cf_name_bad(x text) returns boolean language sql immutable as $$
  select x is null or btrim(x) !~ '^[A-Za-zÑñÀ-ÿ][A-Za-zÑñÀ-ÿ.''\- ]+$'
      or array_length(regexp_split_to_array(public.cf_nname(x), ' '), 1) < 2
      or exists (select 1 from unnest(regexp_split_to_array(public.cf_nname(x), ' ')) w where length(w) < 2 and w not in ('m', 'n'))
      or public.cf_nname(x) ~ '(^| )(test|testing|asdf|qwerty|sample|admin|coolfix|fake|dummy|user|none|na|xxx+)( |$)'
      or public.cf_nname(x) ~ '([a-z])\1\1'
$$;
grant execute on function public.signup_check(text, text, text, text, text, text[]) to anon, authenticated;

-- 4) Harang sa auth.users: tumatakbo bago magawa ang account. Kapag tugma sa blocked, hindi gagawin ang account.
create or replace function public.guard_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); s text[]; r text;
begin
  if m->>'role' is distinct from 'technician' then return new; end if;
  s := coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(m->'shas') = 'array' then m->'shas' else '[]'::jsonb end)), '{}');
  r := public.cf_blocked_match(coalesce(m->>'name', m->>'full_name'), new.email, m->>'phone', m->>'id_no', m->>'cert_no', s);
  if r <> '' then
    raise exception 'COOLFIX_BLOCKED: Hindi ka makakagawa ng technician account. Kontakin ang CoolFix customer service (email o Facebook page) para sa reactivation ng account mo.';
  end if;
  if coalesce(new.raw_app_meta_data->>'provider', '') <> 'google' then
    if public.cf_name_bad(coalesce(m->>'name', '')) then
      raise exception 'COOLFIX_NAME: Ilagay ang buo at totoong pangalan mo, katulad ng nasa ID.';
    end if;
    if length(public.cf_nid(m->>'id_no')) < 5 then
      raise exception 'COOLFIX_ID: Ilagay ang ID number ng valid ID mo.';
    end if;
    if exists (select 1 from public.profiles where role = 'technician' and id_no <> '' and public.cf_nid(id_no) = public.cf_nid(m->>'id_no')) then
      raise exception 'COOLFIX_DUPID: May technician account na gamit ang ID number na ito.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_guard on auth.users;
create trigger on_auth_user_guard before insert on auth.users
  for each row execute function public.guard_new_user();

-- Pagkatapos magawa ang profile (handle_new_user), ilagay ang ID type, ID number at cert number.
create or replace function public.tech_new_user_ids() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m->>'role' = 'technician' then
    update public.profiles set id_type = left(btrim(coalesce(m->>'id_type', '')), 40),
      id_no = left(upper(btrim(coalesce(m->>'id_no', ''))), 40), cert_no = left(upper(btrim(coalesce(m->>'cert_no', ''))), 40)
     where id = new.id and role = 'technician';
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_zz_ids on auth.users;
create trigger on_auth_user_zz_ids after insert on auth.users
  for each row execute function public.tech_new_user_ids();

-- 5) Bantay sa profiles -----------------------------------------------------------
create or replace function public.guard_tech_acct() returns trigger
language plpgsql security definer set search_path = public as $$
declare adm boolean := public.is_admin(); sys boolean := auth.uid() is null; m text; sh text[];
begin
  if not adm and not sys then
    -- Admin lang ang nagpapalit ng status ng account
    new.acct_status := old.acct_status; new.acct_note := old.acct_note;
    -- ID number: pwedeng ilagay kung wala pa; ang pagpalit pagkatapos ay sa admin lang.
    if old.id_no <> '' then new.id_no := old.id_no; new.id_type := old.id_type; end if;
    if old.cert_no <> '' and new.cert_no is distinct from old.cert_no and new.cert_no <> '' then new.cert_no := old.cert_no; end if;
    new.id_no := left(upper(btrim(new.id_no)), 40); new.cert_no := left(upper(btrim(new.cert_no)), 40);
  end if;
  if new.role = 'technician' and new.acct_status = 'active' and not adm then
    -- Bagong upload o naging technician (hal. Google sign-up): tingnan kung tugma sa blocked.
    if new.docs is distinct from old.docs or new.role is distinct from old.role or new.id_no is distinct from old.id_no
       or new.cert_no is distinct from old.cert_no then
      select coalesce(array_agg(d.value->>'sha'), '{}') into sh from jsonb_each(coalesce(new.docs, '{}'::jsonb)) d where jsonb_typeof(d.value) = 'object';
      -- Hindi isinasama ang pangalan dito (baka may kapangalan lang); sa sign-up lang ito tinitingnan.
      m := public.cf_blocked_match(null, new.email, new.phone, new.id_no, new.cert_no, sh, new.id);
      if m <> '' then
        new.acct_status := m; new.acct_note := 'Awtomatiko: tugma sa account na naka-' || case when m = 'banned' then 'ban' else 'pause' end;
      end if;
    end if;
  end if;
  if new.acct_status <> 'active' then new.online := false; end if;
  if not adm and not sys and new.role = 'technician' and new.online and not old.online and new.acct_status <> 'active' then
    raise exception 'Naka-% ang account mo. Kontakin ang CoolFix customer service (email o Facebook page).',
      case when new.acct_status = 'banned' then 'ban' else 'pause' end;
  end if;
  return new;
end $$;
drop trigger if exists profiles_acct on public.profiles;
create trigger profiles_acct before update on public.profiles
  for each row execute function public.guard_tech_acct();

-- Kapag nagbago ang status: itabi o alisin sa blocked list, at ipaalam sa technician.
create or replace function public.after_tech_acct() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.acct_status is distinct from old.acct_status or (new.acct_status <> 'active' and new.acct_note is distinct from old.acct_note) then
    if new.acct_status = 'active' then
      delete from public.blocked_identities where profile_id = new.id;
      perform public.cf_push(new.id, 'Active na ulit ang CoolFix account mo', 'Pwede ka nang mag-online at tumanggap ng booking.', './', 'acct');
    else
      perform public.cf_snap_identity(new.id);
      perform public.cf_push(new.id, case when new.acct_status = 'banned' then 'Na-ban ang CoolFix account mo' else 'Naka-pause ang CoolFix account mo' end,
        coalesce(nullif(new.acct_note, ''), 'Kontakin ang CoolFix customer service para sa detalye.'), './', 'acct');
    end if;
  end if;
  return null;
end $$;
drop trigger if exists profiles_acct_after on public.profiles;
create trigger profiles_acct_after after update on public.profiles
  for each row execute function public.after_tech_acct();

-- Bagong certificate na tugma sa file ng blocked na account: awtomatikong i-pause/ban.
create or replace function public.tech_cert_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text;
begin
  if new.sha !~ '^[0-9a-f]{64}$' then new.sha := ''; return new; end if;
  m := public.cf_blocked_match(null, null, null, null, null, array[new.sha], new.tech_id);
  if m <> '' then
    update public.profiles set acct_status = m, acct_note = 'Awtomatiko: tugma ang certificate sa account na naka-' || case when m = 'banned' then 'ban' else 'pause' end
     where id = new.tech_id and acct_status = 'active';
  end if;
  return new;
end $$;
drop trigger if exists tech_certs_blocked on public.tech_certs;
create trigger tech_certs_blocked before insert on public.tech_certs
  for each row execute function public.tech_cert_blocked();

-- Bawal i-book ang technician na naka-pause o naka-ban.
create or replace function public.booking_tech_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = new.tech_id and acct_status <> 'active') then
    raise exception 'Hindi available ngayon ang technician na ito. Pumili ng iba';
  end if;
  return new;
end $$;
drop trigger if exists bookings_tech_active on public.bookings;
create trigger bookings_tech_active before insert on public.bookings
  for each row execute function public.booking_tech_active();

-- ID-only auto-approve (029): kailangan na ring may ID number.
create or replace function public.auto_approve_id_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and new.role = 'technician' and new.doc_status = 'sinusuri'
     and new.cert_type is null and (new.docs ? 'vid') and new.id_no <> '' and new.acct_status = 'active'
     and not coalesce((select (value)::text::boolean from public.settings where key = 'require_doc_approval'), true) then
    new.doc_status := 'aprubado'; new.doc_note := '';
  end if;
  return new;
end $$;

-- Makikita at mapapalitan ng technician ang sarili niyang ID type/number (sa my_profile).
grant update (id_type, id_no, cert_no) on public.profiles to authenticated;
