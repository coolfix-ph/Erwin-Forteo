-- 066: Security re-check ng mga bagong function mula sa revisions (046-064). Ligtas patakbuhin ulit.
-- Ang mga function na para lang sa loob ng database ay hindi na matatawag mula sa app o internet.

-- a) Lahat ng trigger function: hindi dapat matawag bilang RPC
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- b) Internal helpers (ginagamit lang ng ibang function): bawal tawagin nang direkta.
--    remit_owed / cashbond_bal ay naglalabas ng pera ng kahit sinong technician kapag bukas.
revoke execute on function public.remit_owed(uuid) from public, anon, authenticated;
revoke execute on function public.cashbond_bal(uuid) from public, anon, authenticated;
revoke execute on function public.cashbond_low(uuid) from public, anon, authenticated;
revoke execute on function public.cf_snap_identity(uuid) from public, anon, authenticated;
revoke execute on function public.cf_tech_shas(uuid) from public, anon, authenticated;

-- c) Kailangang naka-login: alisin sa anon (hindi naka-login)
revoke execute on function public.my_remit() from public, anon;
revoke execute on function public.admin_remit_list() from public, anon;
revoke execute on function public.tech_cust_pos(uuid) from public, anon;
revoke execute on function public.tech_set_parts(bigint, integer, text) from public, anon;
revoke execute on function public.tech_queue_booking(bigint, timestamptz) from public, anon;
revoke execute on function public.tech_undo_done(bigint) from public, anon;
revoke execute on function public.tech_cancel_booking(bigint, text) from public, anon;
grant execute on function public.my_remit(), public.admin_remit_list(), public.tech_cust_pos(uuid),
  public.tech_set_parts(bigint, integer, text), public.tech_queue_booking(bigint, timestamptz),
  public.tech_undo_done(bigint), public.tech_cancel_booking(bigint, text) to authenticated;
-- Naiiwang bukas sa anon (kailangan bago mag-login): signup_check, find_login_email, company_list, log_install.
