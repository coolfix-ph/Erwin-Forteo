-- CoolFix: i-ON ang top-up ng wallet ng technician.
-- (Pwede ring gamitin ang "I-activate" sa Admin → Wallet → "Top-up ng wallet ng technician (ON/OFF)".)
insert into public.settings (key, value) values ('topup_on', 'true'::jsonb)
on conflict (key) do update set value = excluded.value;
select (select value from public.settings where key = 'topup_on') as topup_on,
       (select value from public.settings where key = 'topup_min') as topup_min;
