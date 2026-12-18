-- LUMEN Stage 3: Persistent Student Feedback (Supabase PostgreSQL + RLS)
-- Apply after 001_student_progress.sql

create table if not exists public.feedback_submissions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references auth.users(id) on delete set null,
  category text not null check (char_length(trim(category)) between 1 and 80),
  subject text not null check (char_length(trim(subject)) between 1 and 160),
  message text not null check (char_length(trim(message)) between 1 and 4000),
  circuit_id text,
  explanation_id text,
  activity_type text,
  submission_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists ix_feedback_student_created
  on public.feedback_submissions (student_id, created_at desc);

create unique index if not exists uq_feedback_submission_hash
  on public.feedback_submissions (submission_hash);

alter table public.feedback_submissions enable row level security;

-- Authenticated students can read only their own feedback rows.
create policy "feedback_select_own" on public.feedback_submissions
  for select using (auth.uid() is not null and auth.uid() = student_id);

-- Authenticated students can insert feedback only under their own auth.uid().
create policy "feedback_insert_own" on public.feedback_submissions
  for insert with check (auth.uid() is not null and auth.uid() = student_id);
