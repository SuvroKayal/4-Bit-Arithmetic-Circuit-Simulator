-- LUMEN Student Data Foundation (Supabase PostgreSQL + RLS)
-- Apply via Supabase SQL Editor or `supabase db push`

create extension if not exists "pgcrypto";

create table if not exists public.student_profiles (
  student_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  local_progress_migrated boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  active_circuit_id text,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists ix_learning_sessions_student_started
  on public.learning_sessions (student_id, started_at desc);

create table if not exists public.circuit_activities (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  learning_session_id uuid references public.learning_sessions(id) on delete set null,
  circuit_id text not null,
  activity_type text not null check (activity_type in ('visit', 'simulate', 'lesson_step', 'truth_table', 'local_migration')),
  inputs_json jsonb not null default '{}'::jsonb,
  is_correct boolean,
  hint_used boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ix_circuit_activities_student_circuit
  on public.circuit_activities (student_id, circuit_id, created_at desc);

create table if not exists public.challenge_attempts (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  challenge_id text not null,
  circuit_id text not null,
  submitted_inputs_json jsonb not null default '{}'::jsonb,
  is_correct boolean not null,
  hint_count integer not null default 0 check (hint_count >= 0),
  created_at timestamptz not null default now()
);
create index if not exists ix_challenge_attempts_student_challenge
  on public.challenge_attempts (student_id, challenge_id, created_at desc);

create table if not exists public.concept_mastery (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  concept_key text not null,
  circuit_id text,
  mastery_score numeric(4, 3) not null check (mastery_score >= 0 and mastery_score <= 1),
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  attempts_total integer not null default 0,
  attempts_correct integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (student_id, concept_key)
);

create table if not exists public.misconception_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  misconception_code text not null,
  concept_key text not null,
  circuit_id text not null,
  status text not null check (status in ('suspected', 'verified', 'resolved')),
  occurrence_count integer not null default 1 check (occurrence_count >= 1),
  evidence_json jsonb not null default '{}'::jsonb,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (student_id, misconception_code, circuit_id)
);

-- Strict Student-Only Row-Level Security (RLS)
alter table public.student_profiles enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.circuit_activities enable row level security;
alter table public.challenge_attempts enable row level security;
alter table public.concept_mastery enable row level security;
alter table public.misconception_records enable row level security;

create policy "student_profiles_owner_all" on public.student_profiles
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);

create policy "learning_sessions_owner_all" on public.learning_sessions
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);

create policy "circuit_activities_owner_all" on public.circuit_activities
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);

create policy "challenge_attempts_owner_all" on public.challenge_attempts
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);

create policy "concept_mastery_owner_all" on public.concept_mastery
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);

create policy "misconception_records_owner_all" on public.misconception_records
  for all using (auth.uid() = student_id) with check (auth.uid() = student_id);
