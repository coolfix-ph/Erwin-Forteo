-- 024: Auto-approved na account ng technician, at iba pang dokumento sa Tech dashboard
-- (Barangay Clearance, pinakabagong NBI Clearance, COE kung meron).
-- Patakbuhin sa SQL Editor pagkatapos ng 023. Ligtas patakbuhin ulit.
--
-- Buod:
--  * Hindi na kailangang hintayin ang admin: makakapag-online at matatanggap ng booking ang technician
--    pagka-sign up (may Valid ID). Sinusuri pa rin ng admin ang mga dokumento pagkatapos.
--    Ang badge na "Certified and Verified Technician" at ang installation/major repair (NC II)
--    ay kailangan pa rin ng pag-apruba ng admin. Kapag tinanggihan ng admin, mag-o-offline ang technician.
--  * Brgy Clearance, NBI at COE: naka-save sa tech_certs (kind = 'brgy', 'nbi', 'coe') pero PRIBADO.
--    Ang technician at admin lang ang makakakita. Hindi ito lumalabas sa customer kahit aprubado.

-- 1) Auto-approve ng account
insert into public.settings (key, value) values ('require_doc_approval', 'false'::jsonb)
  on conflict (key) do update set value = 'false'::jsonb;

-- 2) Bagong uri ng dokumento
alter table public.tech_certs drop constraint if exists tech_certs_kind_check;
alter table public.tech_certs add constraint tech_certs_kind_check check (kind in ('nc2', 'training', 'brgy', 'nbi', 'coe'));

-- Hanggang 12 (8 certificate + 3 dokumento + palugit)
create or replace function public.guard_tech_cert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_admin() then
      if not exists (select 1 from public.profiles where id = auth.uid() and role = 'technician') then
        raise exception 'Technician lang ang pwedeng magdagdag ng certificate';
      end if;
      new.tech_id := auth.uid(); new.status := 'sinusuri'; new.note := ''; new.reviewed_at := null;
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

-- 3) Customer: NC II at training certificate lang na aprubado ang nakikita (hindi ang Brgy, NBI, COE)
drop policy if exists "tech_certs read" on public.tech_certs;
create policy "tech_certs read" on public.tech_certs for select to authenticated
  using ((status = 'aprubado' and kind in ('nc2', 'training')) or tech_id = auth.uid() or public.is_admin());

drop policy if exists "tech-certs read" on storage.objects;
create policy "tech-certs read" on storage.objects for select to authenticated
  using (bucket_id = 'tech-certs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()
    or exists (select 1 from public.tech_certs c where c.path = storage.objects.name and c.status = 'aprubado'
      and c.kind in ('nc2', 'training'))));
