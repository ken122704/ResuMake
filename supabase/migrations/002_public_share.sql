-- Optional: Enable anonymous recruiters (e.g. from OnlineJobs.ph) to view
-- a read-only resume ONLY when they have its exact unguessable share_token.

create or replace function public.get_shared_resume(p_token text)
returns table (
  resume_id uuid,
  title text,
  personal_details jsonb,
  experiences jsonb,
  projects jsonb,
  educations jsonb,
  skills text
)
language sql
security definer
set search_path = public
as $$
  select
    r.resume_id,
    r.title,
    r.personal_details,
    r.experiences,
    r.projects,
    r.educations,
    r.skills
  from public.resumes r
  where r.share_token = p_token
    and p_token is not null
    and length(p_token) >= 8
  limit 1;
$$;

grant execute on function public.get_shared_resume(text) to anon, authenticated;
