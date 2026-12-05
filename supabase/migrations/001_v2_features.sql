-- ResuMake v2 Schema Migration
-- Run this in your Supabase SQL Editor before using Phase 2–4 features.

-- 1. Extend existing resumes table for Master/Tailored versioning & share links
alter table public.resumes
  add column if not exists is_master boolean default false,
  add column if not exists parent_resume_id uuid references public.resumes(resume_id) on delete set null,
  add column if not exists target_company text,
  add column if not exists target_role text,
  add column if not exists job_description text,
  add column if not exists ats_score integer,
  add column if not exists ats_feedback jsonb,
  add column if not exists tailored_pitch text,
  add column if not exists share_token text unique;

-- 2. User autofill & job-matching preferences
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target_roles text[] default '{}',
  preferred_locations text[] default '{Philippines, Remote}',
  remote_only boolean default true,
  expected_salary text,
  notice_period text,
  work_authorization text,
  linkedin_url text,
  github_url text,
  portfolio_url text,
  custom_qa jsonb default '[]'::jsonb,
  updated_at timestamptz default now()
);

-- 3. Application Tracker
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid references public.resumes(resume_id) on delete set null,
  company text not null,
  role text not null,
  platform text default 'Direct',
  job_url text,
  job_description text,
  salary_range text,
  ats_score integer,
  status text not null default 'saved'
    check (status in ('saved', 'applied', 'interview', 'offer', 'rejected', 'ghosted')),
  notes text,
  applied_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_applications_user_status
  on public.applications (user_id, status);

create index if not exists idx_applications_user_url
  on public.applications (user_id, job_url);

-- 4. Best-Match Job Feed
create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  external_id text not null,
  source text not null,
  company text not null,
  role text not null,
  location text,
  salary text,
  job_url text not null,
  job_description text,
  match_score integer not null default 0,
  match_reason text,
  matched_skills text[] default '{}',
  missing_skills text[] default '{}',
  status text not null default 'new'
    check (status in ('new', 'saved', 'applied', 'dismissed')),
  created_at timestamptz default now(),
  unique (user_id, external_id, source)
);

create index if not exists idx_job_matches_user_score
  on public.job_matches (user_id, match_score desc);

-- 5. Enable Row Level Security
alter table public.user_profiles enable row level security;
alter table public.applications enable row level security;
alter table public.job_matches enable row level security;

drop policy if exists "Users manage own profile" on public.user_profiles;
create policy "Users manage own profile" on public.user_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own applications" on public.applications;
create policy "Users manage own applications" on public.applications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage own job matches" on public.job_matches;
create policy "Users manage own job matches" on public.job_matches
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
