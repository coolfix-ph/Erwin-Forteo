-- CoolFix 093: company profile (logo, permits, social media) at sariling invite link ng company
-- para sa mga technician nila. Ligtas patakbuhin ulit. Kailangan muna ang 018_company_site.sql.
--
-- logo     : path sa public na bucket 'avatars' (<company id>/<file>.jpg). Pareho ng profile pic.
-- permits  : [{k, path, name, type, exp, at}]. Nasa pribadong bucket 'tech-docs' (<company id>/permit-...),
--            kaya ang company at ang admin lang ang makakakita ng mismong file.
-- socials  : {fb, tt, ig, vb, wa, tg} na buong link (https://... o viber://...).
-- join_code: code sa invite link (?join=CODE). join_open = false para isara ang link.

alter table public.companies add column if not exists logo text;
alter table public.companies add column if not exists socials jsonb not null default '{}'::jsonb;
alter table public.companies add column if not exists permits jsonb not null default '[]'::jsonb;
-- volatile na default: iba-ibang code sa bawat lumang company
alter table public.companies add column if not exists join_code text not null
  default substr(md5(random()::text || clock_timestamp()::text), 1, 8);
alter table public.companies add column if not exists join_open boolean not null default true;
create unique index if not exists companies_join_code_idx on public.companies (join_code);

alter table public.companies drop constraint if exists companies_socials_ok;
alter table public.companies add constraint companies_socials_ok
  check (jsonb_typeof(socials) = 'object' and length(socials::text) < 2000);
alter table public.companies drop constraint if exists companies_permits_ok;
alter table public.companies add constraint companies_permits_ok
  check (jsonb_typeof(permits) = 'array' and jsonb_array_length(permits) <= 20 and length(permits::text) < 10000);

-- Company: i-save ang logo, social media at permits. Sa RPC lang, para hindi mabago ng company ang status nila.
create or replace function public.company_save(p_logo text, p_socials jsonb, p_permits jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := auth.uid()::text; k text; v text; p jsonb;
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  if p_logo is not null and p_logo <> '' and p_logo not like me || '/%' then raise exception 'Mali ang logo'; end if;
  if jsonb_typeof(coalesce(p_socials, '{}'::jsonb)) <> 'object' then raise exception 'Mali ang social media'; end if;
  for k, v in select * from jsonb_each_text(coalesce(p_socials, '{}'::jsonb)) loop
    if k not in ('fb', 'tt', 'ig', 'vb', 'wa', 'tg') or length(v) > 200 or v !~ '^(https://|viber://)' then
      raise exception 'Mali ang link ng %', k;
    end if;
  end loop;
  if jsonb_typeof(coalesce(p_permits, '[]'::jsonb)) <> 'array' then raise exception 'Mali ang permits'; end if;
  for p in select * from jsonb_array_elements(coalesce(p_permits, '[]'::jsonb)) loop
    if coalesce(p->>'path', '') not like me || '/permit-%'
       or coalesce(p->>'k', '') not in ('dti_sec', 'mayor', 'bir', 'brgy', 'iba')
       or (coalesce(p->>'exp', '') <> '' and p->>'exp' !~ '^\d{4}-\d{2}-\d{2}$') then
      raise exception 'Mali ang detalye ng permit';
    end if;
  end loop;
  update public.companies set logo = nullif(p_logo, ''), socials = coalesce(p_socials, '{}'::jsonb),
    permits = coalesce(p_permits, '[]'::jsonb)
  where id = auth.uid();
  return (select to_jsonb(c) from public.companies c where id = auth.uid());
end $$;

-- Company: buksan/isara ang invite link, o gumawa ng bago (hindi na gagana ang luma).
create or replace function public.company_join(p_open boolean, p_new boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.companies where id = auth.uid()) then raise exception 'Hindi company account ito'; end if;
  update public.companies set join_open = coalesce(p_open, join_open),
    join_code = case when p_new then substr(md5(random()::text || clock_timestamp()::text), 1, 8) else join_code end
  where id = auth.uid();
  return (select jsonb_build_object('join_code', join_code, 'join_open', join_open) from public.companies where id = auth.uid());
end $$;

-- Invite link: pangalan at logo ng company (kahit hindi pa naka-log in). Aprubado at bukas na link lang.
create or replace function public.company_by_code(c text) returns table (id uuid, name text, logo text)
language sql stable security definer set search_path = public as $$
  select x.id, x.name, x.logo from public.companies x
  where x.join_code = lower(trim(c)) and x.status = 'aprubado' and x.join_open
$$;

revoke execute on function public.company_save(text, jsonb, jsonb), public.company_join(boolean, boolean) from public, anon;
grant execute on function public.company_save(text, jsonb, jsonb), public.company_join(boolean, boolean) to authenticated;
revoke execute on function public.company_by_code(text) from public;
grant execute on function public.company_by_code(text) to anon, authenticated;
