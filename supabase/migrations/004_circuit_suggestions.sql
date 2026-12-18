-- LUMEN Stage 11: Suggested Circuit Submission Workflow (Supabase PostgreSQL + RLS)
-- Apply after 003_learning_records_adaptive.sql

create table if not exists public.circuit_suggestions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 3 and 100),
  category text not null check (char_length(trim(category)) between 2 and 64),
  description text not null check (char_length(trim(description)) between 10 and 2000),
  learning_purpose text not null check (char_length(trim(learning_purpose)) between 10 and 1000),
  configuration_json jsonb,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  submission_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ix_circuit_suggestions_student_created
  on public.circuit_suggestions (student_id, created_at desc);

create unique index if not exists uq_circuit_suggestions_hash
  on public.circuit_suggestions (submission_hash);

alter table public.circuit_suggestions enable row level security;

-- Students can view only their own suggestions.
create policy "circuit_suggestions_select_own" on public.circuit_suggestions
  for select using (auth.uid() is not null and auth.uid() = student_id);

-- Students can insert only pending suggestions under their own auth.uid().
create policy "circuit_suggestions_insert_own_pending" on public.circuit_suggestions
  for insert with check (
    auth.uid() is not null
    and auth.uid() = student_id
    and status = 'pending'
  );

-- Note: No UPDATE policy is granted to ordinary students; approval (accepted/rejected)
-- is restricted to authorized maintainers via Supabase Dashboard / service-role CLI.
