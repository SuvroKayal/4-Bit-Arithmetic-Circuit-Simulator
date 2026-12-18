# LUMEN — Supabase Setup & Google OAuth Guide

## 1. Manual Supabase Project Setup
1. Create a Supabase project in the Supabase Dashboard.
2. Open **SQL Editor** and run `supabase/migrations/001_student_progress.sql`, `supabase/migrations/002_feedback_submissions.sql`, `supabase/migrations/003_learning_records_adaptive.sql`, and `supabase/migrations/004_circuit_suggestions.sql`.
3. Verify all tables (`student_profiles`, `learning_sessions`, `circuit_activities`, `challenge_attempts`, `concept_mastery`, `misconception_records`, `feedback_submissions`, `learning_events`, `learning_recommendations`, `circuit_suggestions`) have **Row-Level Security (RLS) enabled** with `auth.uid() = student_id` policies.

## 2. Google OAuth Configuration
1. In **Google Cloud Console** → **APIs & Services** → **Credentials**, create an OAuth 2.0 Client ID (Web application).
2. Add your Supabase callback URL to **Authorized redirect URIs**:
   `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. In **Supabase Dashboard** → **Authentication** → **Providers** → **Google**, enable Google and paste the Client ID and Client Secret.
4. Under **Authentication** → **URL Configuration**, add `http://localhost:3000` (local dev) and your production Vercel domain to **Redirect URLs**.

## 3. Environment Variables
Set these in your local `.env` (never committed) and deployment host settings:
- Frontend (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- Backend (`SUPABASE_URL`, `SUPABASE_JWT_SECRET` for verifying Supabase JWTs server-side — never trust frontend-supplied `student_id`).

## 4. `localStorage` Progress Migration Flow
1. Unauthenticated users continue using local `lumen-progress` (`src/utils/progressStore.js`).
2. After real Google OAuth sign-in, `migrateLocalProgressPayload()` (`src/services/supabaseAuth.js`) sanitizes local `circuitsVisited` and `challengesSolved` IDs and submits them once when `student_profiles.local_progress_migrated` is `false`.
3. When Supabase env vars are missing, `getSupabaseConfigStatus()` reports `configured: false` and authentication actions fail explicitly instead of simulating login.
