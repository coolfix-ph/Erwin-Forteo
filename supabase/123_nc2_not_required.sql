-- CoolFix 123: hindi na kailangan ang NC II para makakuha ng Aircon Installation, Dismantling at iba pang trabaho.
-- Inaalis lang ang "NC II certified na technician lang..." na pagsusuri sa prep_booking (bagong booking) at
-- edit_ask (pagbabago ng serbisyo). Ang kasalukuyang bersyon ng mga function ang binabago, kaya walang ibang nagagalaw.
-- Hindi nagagalaw ang NC II certificate at ang Certified and Verified badge. Ligtas patakbuhin ulit.
begin;
do $do$
declare f record; d text;
begin
  for f in select p.oid, p.proname from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('prep_booking', 'edit_ask')
              and p.prosrc like '%NC II certified na technician lang%' loop
    d := regexp_replace(pg_get_functiondef(f.oid),
      '\mif \([^;]*NC II certified na technician lang ang pwede sa serbisyong ito''\s*;\s*end if;', '');
    if d like '%NC II certified na technician lang%' then
      raise exception 'Hindi naalis ang NC II na pagsusuri sa %. Walang binago.', f.proname;
    end if;
    execute d;
  end loop;
end $do$;
update public.settings set value = '[]'::jsonb where key = 'nc2_only' and value <> '[]'::jsonb;
commit;

-- Tsek: dapat 0 ang may_nc2_pa at 2 ang functions_ok
select count(*) filter (where prosrc like '%NC II certified na technician lang%') as may_nc2_pa, count(*) as functions_ok
from pg_proc where pronamespace = 'public'::regnamespace and proname in ('prep_booking', 'edit_ask');
