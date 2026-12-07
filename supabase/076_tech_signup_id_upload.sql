-- 076: Sign-up ng technician: litrato ng Valid ID na lang, wala nang ID number.
-- Patakbuhin sa SQL Editor pagkatapos ng 068. Ligtas patakbuhin ulit.
--
-- Buod:
--  * Hindi na hinihingi ang ID number sa sign-up (050 ang dating humihingi). Uri ng ID at litrato ng ID
--    ang kailangan, at sinusuri ito ng admin bago makapag-online ang technician (068).
--  * Bawal ang parehong litrato ng ID sa dalawang technician account (fingerprint/SHA-256 ng file).
--  * Patuloy pa rin: harang sa naka-ban o naka-pause (pangalan, email, cellphone, file), pagsuri ng pangalan,
--    at hindi pwedeng parehong ID number kung meron (mga lumang account).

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
    if cardinality(s) = 0 then
      raise exception 'COOLFIX_IDFILE: I-upload ang litrato ng valid ID mo.';
    end if;
    if public.cf_nid(m->>'id_no') <> '' and exists (select 1 from public.profiles where role = 'technician' and id_no <> '' and public.cf_nid(id_no) = public.cf_nid(m->>'id_no')) then
      raise exception 'COOLFIX_DUPID: May technician account na gamit ang ID na ito.';
    end if;
    if exists (select 1 from public.profiles where role = 'technician' and docs->'vid'->>'sha' = any (s)) then
      raise exception 'COOLFIX_DUPID: May technician account na gamit ang ID na ito.';
    end if;
  end if;
  return new;
end $$;

-- Check bago mag-sign up (para sa malinaw na mensahe sa app): parehong litrato ng ID = 'dup_id'.
create or replace function public.signup_check(p_name text, p_email text, p_phone text, p_id_no text default '', p_cert_no text default '', p_shas text[] default '{}')
returns text language plpgsql stable security definer set search_path = public as $$
declare m text; sh text[] := array(select x from unnest(coalesce(p_shas, '{}')) x where x ~ '^[0-9a-f]{64}$');
begin
  if public.cf_name_bad(p_name) then return 'bad_name'; end if;
  m := public.cf_blocked_match(p_name, p_email, p_phone, p_id_no, p_cert_no, sh);
  if m <> '' then return m; end if;
  if public.cf_nid(p_id_no) <> '' and exists (select 1 from public.profiles where role = 'technician' and id_no <> '' and public.cf_nid(id_no) = public.cf_nid(p_id_no)) then
    return 'dup_id';
  end if;
  if exists (select 1 from public.profiles where role = 'technician' and docs->'vid'->>'sha' = any (sh)) then
    return 'dup_id';
  end if;
  return '';
end $$;

revoke execute on function public.guard_new_user() from public, anon, authenticated;
grant execute on function public.signup_check(text, text, text, text, text, text[]) to anon, authenticated;
