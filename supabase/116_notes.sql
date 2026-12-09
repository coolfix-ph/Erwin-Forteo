-- CoolFix 116: Notes na may paalala para sa technician at company.
-- Naglalagay sila ng note para sa naka-schedule na gawa (petsa at oras), at may notification nang dalawang beses:
--   1) 1 araw bago ang oras, at 2) 3 oras bago ang oras.
-- Kahit sarado ang app: bawat 5 minuto, ang cron na "coolfix-notes" ang nagpipila ng push notification (cf_push, 017).
-- Lumalabas din ang paalala sa bell at pop-up ng app (kinukuwenta ng app mula sa due_at).
-- Sarili lang niyang notes ang nakikita at nababago ng bawat user. Ligtas patakbuhin ulit.
-- Kailangan muna ang 017_engagement.sql (cf_push, cf_when, pg_cron).

create table if not exists public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  due_at timestamptz not null,
  done boolean not null default false,
  set_at timestamptz not null default now(),   -- kailan huling inilagay ang petsa at oras
  r1_at timestamptz,                           -- kailan naipadala ang paalala 1 araw bago
  r2_at timestamptz,                           -- kailan naipadala ang paalala 3 oras bago
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user on public.notes (user_id, due_at);
create index if not exists notes_wait on public.notes (due_at) where not done and r2_at is null;

-- Bantay: sariling note lang, technician o company lang, at bagong oras = bagong paalala.
create or replace function public.notes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.user_id := auth.uid();
      if not exists (select 1 from public.profiles where id = auth.uid() and role in ('technician', 'company'))
         and not exists (select 1 from public.companies where id = auth.uid()) then
        raise exception 'Para sa technician at company lang ang Notes';
      end if;
      if (select count(*) from public.notes where user_id = auth.uid() and not done) >= 300 then
        raise exception 'Masyadong marami na ang bukas mong notes. Tapusin o burahin muna ang iba';
      end if;
    elsif new.user_id is distinct from old.user_id then
      raise exception 'Bawal ilipat ang note';
    end if;
  end if;
  new.title := btrim(new.title); new.body := btrim(coalesce(new.body, ''));
  if tg_op = 'INSERT' or new.due_at is distinct from old.due_at then
    if new.due_at < now() - interval '1 minute' then raise exception 'Nakalipas na ang petsa at oras na pinili'; end if;
    new.set_at := now(); new.r1_at := null; new.r2_at := null;
  elsif auth.uid() is not null then
    new.set_at := old.set_at; new.r1_at := old.r1_at; new.r2_at := old.r2_at;
  end if;
  if tg_op = 'INSERT' then new.created_at := now(); end if;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.notes_guard() from public, anon, authenticated;
drop trigger if exists notes_guard on public.notes;
create trigger notes_guard before insert or update on public.notes for each row execute function public.notes_guard();

alter table public.notes enable row level security;
drop policy if exists "notes own" on public.notes;
create policy "notes own" on public.notes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.notes from anon;
revoke all on public.notes from authenticated;
grant select, insert, delete on public.notes to authenticated;
grant update (title, body, due_at, done) on public.notes to authenticated;

-- Bawat 5 minuto: ipila ang paalala. Ang 1 araw ay para lang sa note na nailagay nang mas maaga sa 20 oras bago;
-- ang 3 oras ay para sa note na nailagay nang mas maaga sa 2 oras bago (para hindi agad tumunog pagka-save).
create or replace function public.notes_tick() returns void
language plpgsql security definer set search_path = public as $$
declare n record; k text; ttl text;
begin
  for n in select * from public.notes
           where not done and r2_at is null and due_at > now() and due_at <= now() + interval '24 hours'
           order by due_at limit 500 for update skip locked loop
    k := n.id || '-' || floor(extract(epoch from n.due_at))::bigint;
    ttl := left(n.title, 100);
    if n.due_at <= now() + interval '3 hours' then
      if n.set_at <= n.due_at - interval '2 hours' then
        perform public.cf_push(n.user_id, 'Paalala: 3 oras na lang · ' || ttl, public.cf_when(n.due_at) || case when n.body <> '' then ' · ' || left(n.body, 120) else '' end,
          './#nt', 'nt' || n.id, 'nt2-' || k);
      end if;
      update public.notes set r2_at = now(), r1_at = coalesce(r1_at, now()) where id = n.id;
    elsif n.r1_at is null then
      if n.set_at <= n.due_at - interval '20 hours' then
        perform public.cf_push(n.user_id, 'Paalala: bukas na · ' || ttl, public.cf_when(n.due_at) || case when n.body <> '' then ' · ' || left(n.body, 120) else '' end,
          './#nt', 'nt' || n.id, 'nt1-' || k);
      end if;
      update public.notes set r1_at = now() where id = n.id;
    end if;
  end loop;
end $$;
revoke execute on function public.notes_tick() from public, anon, authenticated;

do $$ begin
  perform cron.unschedule('coolfix-notes');
exception when others then null;
end $$;
select cron.schedule('coolfix-notes', '*/5 * * * *', $$select public.notes_tick()$$);
