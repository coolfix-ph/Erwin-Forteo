-- 029: Automatic na pag-apruba ng bagong technician account at ng pribadong dokumento.
-- Patakbuhin sa SQL Editor pagkatapos ng 028. Ligtas patakbuhin ulit.
--
-- Buod:
--  * Technician na Valid ID lang ang ipinasa (walang NC II o training certificate): aprubado agad.
--  * Barangay Clearance, NBI at COE (pribado, admin lang ang nakakakita): aprubado agad pagka-upload.
--  * NC II at training certificate: sinusuri pa rin ng admin, dahil ito ang nagbibigay ng
--    Certified and Verified badge at ng karapatang tumanggap ng installation at major repair.
--    May "Aprubahan lahat" na button ang admin sa Requirements para hindi isa-isa.
--  * Gumagana lang ito habang naka-off ang require_doc_approval (auto-approved, 024).

-- 1) Profile: Valid ID lang -> aprubado. Tumatakbo pagkatapos ng guard_role (profiles_zz_ ang pangalan).
create or replace function public.auto_approve_id_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() and new.role = 'technician' and new.doc_status = 'sinusuri'
     and new.cert_type is null and (new.docs ? 'vid')
     and not coalesce((select (value)::text::boolean from public.settings where key = 'require_doc_approval'), true) then
    new.doc_status := 'aprubado'; new.doc_note := '';
  end if;
  return new;
end $$;
drop trigger if exists profiles_zz_auto_approve on public.profiles;
create trigger profiles_zz_auto_approve before update on public.profiles
  for each row execute function public.auto_approve_id_only();

-- 2) Brgy Clearance, NBI, COE: aprubado agad pagka-upload.
create or replace function public.guard_tech_cert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() then
      if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
        raise exception 'Technician lang ang pwedeng magdagdag ng certificate';
      end if;
      new.tech_id := auth.uid(); new.note := ''; new.reviewed_at := null;
      new.status := case when new.kind in ('brgy', 'nbi', 'coe') then 'aprubado' else 'sinusuri' end;
    end if;
    if new.path !~ ('^' || new.tech_id::text || '/[A-Za-z0-9._-]{1,80}$') then
      raise exception 'Hindi tamang file';
    end if;
    if (select count(*) from public.tech_certs where tech_id = new.tech_id) >= 12 then
      raise exception 'Masyado nang marami ang na-upload. Alisin muna ang hindi na kailangan';
    end if;
    new.created_at := now();
    return new;
  end if;
  if not public.is_admin() then raise exception 'Ang admin lang ang pwedeng mag-apruba ng certificate'; end if;
  if new.tech_id <> old.tech_id or new.path <> old.path or new.mime <> old.mime or new.kind <> old.kind then
    raise exception 'Bawal palitan ang file ng certificate';
  end if;
  if new.status is distinct from old.status then new.reviewed_at := now(); end if;
  if new.status = 'aprubado' then new.note := ''; end if;
  return new;
end $$;

-- 3) Ang mga naghihintay ngayon na Valid ID lang, at ang pribadong dokumento: aprubahan na.
--    (Pansamantalang pinapatay ang bantay na trigger dahil hindi admin ang SQL Editor.)
alter table public.profiles disable trigger profiles_guard_role;
alter table public.tech_certs disable trigger tech_certs_guard;
update public.profiles set doc_status = 'aprubado', doc_note = ''
  where role = 'technician' and doc_status = 'sinusuri' and cert_type is null and docs ? 'vid';
update public.tech_certs set status = 'aprubado', note = '', reviewed_at = now()
  where status = 'sinusuri' and kind in ('brgy', 'nbi', 'coe');
alter table public.profiles enable trigger profiles_guard_role;
alter table public.tech_certs enable trigger tech_certs_guard;
