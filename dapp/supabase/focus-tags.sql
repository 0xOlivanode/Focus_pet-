-- What players focus on, added up for everyone together. Nothing here says who.
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- To see the last 30 days:
--   select tag, sum(sessions) as sessions, round(sum(seconds) / 3600.0) as hours
--   from public.focus_totals where day > current_date - 30 group by tag order by hours desc;

create table if not exists public.focus_totals (
  day      date   not null,
  tag      text   not null check (tag in ('study', 'work', 'code', 'read', 'create', 'faith', 'other')),
  sessions bigint not null default 0,
  seconds  bigint not null default 0,
  primary key (day, tag)
);

-- Scrambled ids of sessions already counted. Deleted after two days.
create table if not exists public.focus_counted (
  key        text primary key,
  created_at timestamptz not null default now()
);
create index if not exists focus_counted_age on public.focus_counted (created_at);

-- Only the server's service role may touch these.
alter table public.focus_totals  enable row level security;
alter table public.focus_counted enable row level security;
revoke all on public.focus_totals, public.focus_counted from anon, authenticated;
grant all on public.focus_totals, public.focus_counted to service_role;

create or replace function public.count_focus(p_key text, p_day date, p_tag text, p_seconds bigint)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.focus_counted (key) values (p_key) on conflict do nothing;
  if not found then return; end if;

  insert into public.focus_totals (day, tag, sessions, seconds) values (p_day, p_tag, 1, p_seconds)
  on conflict (day, tag) do update
    set sessions = public.focus_totals.sessions + 1, seconds = public.focus_totals.seconds + excluded.seconds;

  if random() < 0.02 then delete from public.focus_counted where created_at < now() - interval '2 days'; end if;
end $$;
revoke all on function public.count_focus(text, date, text, bigint) from public, anon, authenticated;
grant execute on function public.count_focus(text, date, text, bigint) to service_role;
