-- 102: Security hygiene (Supabase Security Advisor: "Function Search Path Mutable").
-- Ikinakandado ang search_path ng 8 helper function para hindi sila malinlang ng
-- ibang schema. Walang binabago sa ginagawa ng mga function. Ligtas patakbuhin ulit.
alter function public.avail_ok(jsonb, timestamptz) set search_path = public, pg_temp;
alter function public.cf_sys() set search_path = public, pg_temp;
alter function public.cf_nname(text) set search_path = public, pg_temp;
alter function public.cf_nphone(text) set search_path = public, pg_temp;
alter function public.cf_nid(text) set search_path = public, pg_temp;
alter function public.cf_name_bad(text) set search_path = public, pg_temp;
alter function public.cf_today() set search_path = public, pg_temp;
alter function public.cf_haddr_bad(text) set search_path = public, pg_temp;

-- Check: dapat 8 rows, lahat may search_path
select p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('avail_ok','cf_sys','cf_nname','cf_nphone','cf_nid','cf_name_bad','cf_today','cf_haddr_bad');
