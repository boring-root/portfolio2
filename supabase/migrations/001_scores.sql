-- Global Commit Runner leaderboard.
-- Run this whole file in the Supabase Dashboard SQL Editor.

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique,
  name text not null,
  score integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_submit_at timestamptz not null default now(),
  ip_hash text,
  constraint scores_name_length check (char_length(name) between 1 and 20),
  constraint scores_name_trimmed check (name = btrim(name)),
  constraint scores_score_valid check (
    score > 0
    and score % 10 = 0
    and score <= 1000000
  )
);

create index if not exists scores_leaderboard_idx
  on public.scores (score desc, created_at asc);

alter table public.scores enable row level security;

-- The browser never talks to this table directly. The Netlify Function uses
-- the server-only service_role key, which bypasses RLS.
revoke all on table public.scores from anon, authenticated;
grant select, insert, update on table public.scores to service_role;
