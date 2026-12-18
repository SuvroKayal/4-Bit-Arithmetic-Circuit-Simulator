-- LUMEN Stage 4: Adaptive Learning Records & Mastery Evidence (Supabase PostgreSQL + RLS)
-- Apply after 001_student_progress.sql and 002_feedback_submissions.sql

-- Allow mastery_score to be NULL until sufficient evidence (>= 3 attempts) exists.
alter table public.concept_mastery
  alter column mastery_score drop not null;

alter table public.concept_mastery
  add column if not exists hints_used_total integer not null default 0,
  add column if not exists evidence_status text not null default 'insufficient_data'
    check (evidence_status in ('insufficient_data', 'emerging', 'developing', 'mastered'));

create table if not exists public.learning_events (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references public.learning_sessions(id) on delete set null,
  circuit_id text not null,
  concept_key text not null,
  event_type text not null check (
    event_type in ('circuit_visit', 'question_attempt', 'challenge_attempt', 'hint_used', 'local_migration')
  ),
  question_id text,
  is_correct boolean,
  hint_used boolean not null default false,
  mistake_code text,
  misconception_code text,
  context_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ix_learning_events_student_created
  on public.learning_events (student_id, created_at desc);

create index if not exists ix_learning_events_student_concept
  on public.learning_events (student_id, concept_key, created_at desc);

create table if not exists public.learning_recommendations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  circuit_id text not null,
  concept_key text not null,
  reason_code text not null,
  priority integer not null default 1,
  status text not null default 'pending' check (status in ('pending', 'completed', 'dismissed')),
  created_at timestamptz not null default now()
);

create index if not exists ix_learning_recommendations_student_status
  on public.learning_recommendations (student_id, status, priority);

alter table public.learning_events enable row level security;
alter table public.learning_recommendations enable row level security;

create policy "learning_events_owner_all" on public.learning_events
  for all using (auth.uid() is not null and auth.uid() = student_id)
  with check (auth.uid() is not null and auth.uid() = student_id);

create policy "learning_recommendations_owner_all" on public.learning_recommendations
  for all using (auth.uid() is not null and auth.uid() = student_id)
  with check (auth.uid() is not null and auth.uid() = student_id);
