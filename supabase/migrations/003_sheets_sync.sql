-- ResuMake v2: Google Sheets 2-Way Sync Configuration
-- Run this in your Supabase SQL Editor.

alter table public.user_profiles
  add column if not exists sheets_webhook_url text,
  add column if not exists sheets_secret text,
  add column if not exists sheets_auto_sync boolean default true,
  add column if not exists sheets_last_synced_at timestamptz;
