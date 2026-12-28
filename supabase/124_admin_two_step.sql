-- CoolFix 124: Two-step login ng admin (password + code mula sa Google Authenticator).
-- Kapag may naka-set up nang phone ang admin, hindi siya ituturing na admin ng database hangga't hindi niya nailalagay ang code.
-- Kaya kahit may makaalam ng password at lampasan ang page, wala siyang makikita o mababago sa admin.
-- Ang admin na wala pang naka-set up na phone ay makakapasok pa rin gaya ng dati, para ma-scan niya ang QR.
-- Walang epekto sa customer, technician at company. Ligtas patakbuhin ulit.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
    and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;

-- Tingnan: isang row kada admin. "naka_two_step" = true kapag naka-set up na ang phone.
select p.name, exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified') as naka_two_step
from public.profiles p where p.role = 'admin';
