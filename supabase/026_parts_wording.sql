-- 026: Gamitin ang salitang "parts" sa naka-save na catalog ng serbisyo (sa halip na "parte" o "piyesa").
-- Malinaw na labor lang ang presyo ng repair, at hindi kasama ang parts o materials na bibilhin.
-- Patakbuhin sa Supabase SQL Editor. Ligtas itong patakbuhin ulit.
update public.settings
set value = replace(replace(replace(replace(value::text,
      'Labor lang ang presyo. Hiwalay ang singil sa parte.', 'Labor lang ang presyo. Hindi kasama ang parts o materials na bibilhin.'),
      'Labor lang. Hindi kasama ang piyesa o materyales.', 'Labor lang. Hindi kasama ang parts o materials na bibilhin.'),
      'Check-up, parte, freon at compressor', 'Check-up, parts, freon at compressor'),
      'Electrical at parte', 'Electrical at parts')::jsonb
where key = 'catalog';
