-- 068: Sign-up ng technician: address at mas mahigpit na pagsuri ng Valid ID (revision #5 at #16).
-- Patakbuhin sa SQL Editor pagkatapos ng 067. Ligtas patakbuhin ulit.
--
-- Buod:
--  * #16: Kailangan na ang address (tirahan) sa sign-up ng technician. Naka-save sa profiles.home_addr
--    (pribado: sa technician at admin lang, 067). Puwede pa rin itong palitan sa Account.
--  * #5: Kailangan na ng pag-apruba ng admin ang lahat ng bagong technician (require_doc_approval = true).
--    Hindi na automatic na naaaprubahan ang Valid ID. Hindi makakapag-online o mabu-book ang technician
--    hangga't hindi tinitingnan ng admin na tugma ang pangalan at ID number sa litrato ng ID.
--    (Nasa 050 pa rin ang awtomatikong check: totoong-mukhang pangalan, format at duplicate ng ID number,
--    at harang sa naka-ban o naka-pause.)
--
-- Tandaan: walang app na kayang patunayan nang awtomatiko na totoo ang isang ID. Kaya ang huling
-- check ay ang admin, sa Requirements → Suriin at aprubahan.

-- 1) Address sa sign-up ------------------------------------------------------------
create or replace function public.cf_haddr_bad(x text) returns boolean language sql immutable as $$
  select length(btrim(regexp_replace(coalesce(x, ''), '\s+', ' ', 'g'))) < 10
      or coalesce(x, '') !~ '[A-Za-zÑñ]{3}'
      or coalesce(array_length(regexp_split_to_array(btrim(coalesce(x, '')), '[ ,]+'), 1), 0) < 3
$$;

-- Tumatakbo bago magawa ang login (auth.users). Google sign-in ay walang form, kaya hindi kasama.
create or replace function public.cf_tech_signup_addr() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m->>'role' = 'technician' and coalesce(new.raw_app_meta_data->>'provider', '') <> 'google'
     and public.cf_haddr_bad(m->>'home_addr') then
    raise exception 'COOLFIX_ADDR: Ilagay ang buong address mo (Barangay, Lungsod, Probinsya).';
  end if;
  return new;
end $$;
drop trigger if exists cf_tech_signup_addr on auth.users;
create trigger cf_tech_signup_addr before insert on auth.users
  for each row execute function public.cf_tech_signup_addr();

-- Pagkatapos magawa ang profile: ID type, ID number, cert number (050) at address (bago).
create or replace function public.tech_new_user_ids() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m->>'role' = 'technician' then
    update public.profiles set id_type = left(btrim(coalesce(m->>'id_type', '')), 40),
      id_no = left(upper(btrim(coalesce(m->>'id_no', ''))), 40), cert_no = left(upper(btrim(coalesce(m->>'cert_no', ''))), 40),
      home_addr = left(btrim(regexp_replace(coalesce(m->>'home_addr', ''), '\s+', ' ', 'g')), 300)
     where id = new.id and role = 'technician';
  end if;
  return new;
end $$;

revoke execute on function public.cf_tech_signup_addr(), public.tech_new_user_ids() from public, anon, authenticated;

-- 2) Admin muna ang mag-aapruba ng Valid ID --------------------------------------------
-- Hindi ginagalaw ang mga technician na aprubado na. Ang mga naghihintay pa (sinusuri) ay hindi muna
-- makakapag-online hanggang aprubahan ng admin.
insert into public.settings (key, value) values ('require_doc_approval', 'true'::jsonb)
  on conflict (key) do update set value = 'true'::jsonb;
update public.profiles set online = false where role = 'technician' and online and doc_status <> 'aprubado';
