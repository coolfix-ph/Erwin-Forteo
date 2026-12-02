-- CoolFix 044: hanapin ng customer ang technician gamit ang buong cellphone number o email.
-- Ibinabalik lang ang ID ng technician (hindi ang cellphone o email), at eksaktong tugma lang,
-- para hindi makuha ng kahit sino ang listahan ng contact ng mga technician.
-- Ang paghahanap ayon sa pangalan ay sa app na mismo (nakikita na ang pangalan ng technician).
-- Ligtas patakbuhin ulit.

create or replace function public.find_tech(q text) returns setof uuid
language plpgsql stable security definer set search_path = public as $$
declare s text := lower(btrim(coalesce(q, ''))); d text;
begin
  if auth.uid() is null then return; end if;
  if position('@' in s) > 0 then
    return query select p.id from public.profiles p
      where p.role = 'technician' and lower(btrim(p.email)) = s limit 5;
  else
    d := regexp_replace(s, '\D', '', 'g');
    if length(d) < 10 then return; end if;
    -- Huling 10 digit para tugma ang 0917..., +63 917... at 917...
    d := right(d, 10);
    return query select p.id from public.profiles p
      where p.role = 'technician' and coalesce(p.phone, '') <> ''
        and right(regexp_replace(p.phone, '\D', '', 'g'), 10) = d limit 5;
  end if;
end $$;
revoke execute on function public.find_tech(text) from public, anon;
grant execute on function public.find_tech(text) to authenticated;

-- Para makita mo kung pumasok: dapat true ang lumabas.
select to_regprocedure('public.find_tech(text)') is not null as find_tech;
