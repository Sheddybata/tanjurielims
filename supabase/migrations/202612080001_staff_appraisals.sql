-- 2026 Staff Performance Appraisal Form (shareable at /appraisal)
-- Supports selecting existing staff by Subsidiary/Department OR typing a name for staff not yet on IMS.
-- Section N (Administration Review) is completed inside IMS by HR or Director of Administration.

create extension if not exists "pgcrypto";

create table if not exists public.staff_appraisals (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  review_year integer not null default 2026,
  status text not null default 'submitted',

  -- Section A: Employee and appraisal details
  staff_id uuid references public.staff(id) on delete set null,
  is_unlisted_staff boolean not null default false,
  employee_name text not null,
  employee_number text,
  job_title text not null,
  subsidiary_id uuid references public.subsidiaries(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  subsidiary_name text,
  department_name text,
  work_location text,
  employment_type text not null default 'permanent',
  employment_type_other text,
  commencement_date date,
  supervisor_name text not null,
  supervisor_position text,
  review_period text not null default '1 January – 31 December 2026',
  meeting_date date not null default current_date,

  -- Section B: Role clarity and work expectations
  role_purpose text,
  key_duties text,
  reports_to text,
  work_expectations text,
  duties_clear text,
  duties_clear_note text,
  resources_adequate text,
  resources_adequate_note text,

  -- Section D: Core performance assessment (14 areas, 1-5 or NO)
  core_ratings jsonb not null default '{}'::jsonb,
  average_rating numeric(4, 2),

  -- Section E: Role-specific objectives and deliverables (up to 5)
  objectives jsonb not null default '[]'::jsonb,

  -- Sections F, G, H: Achievements, Gaps, Strengths & Development
  achievements jsonb not null default '{}'::jsonb,
  gaps jsonb not null default '{}'::jsonb,
  strengths_development jsonb not null default '{}'::jsonb,

  -- Section I: Overall performance summary
  overall_rating text not null,
  overall_reason text,
  most_important_contribution text,
  most_important_improvement text,
  recommended_actions text[] not null default '{}',
  recommended_action_other text,

  -- Section J: 2027 Performance improvement & development plan (up to 3)
  development_plan jsonb not null default '[]'::jsonb,

  -- Section K: Employee comments and self-assessment
  employee_self jsonb not null default '{}'::jsonb,

  -- Section L: Appraiser's recommendation
  appraiser_recommendations text[] not null default '{}',
  appraiser_recommendation_other text,

  -- Section M: Discussion, acknowledgement and sign-off
  employee_disagreement text,
  employee_ack_name text,
  employee_ack_date date,
  supervisor_ack_name text,
  supervisor_ack_date date,
  head_of_unit_name text,
  head_of_unit_date date,
  discussion_confirmed boolean not null default true,

  -- Section N: Administration review (office use inside IMS)
  admin_review jsonb not null default '{}'::jsonb,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint staff_appraisals_status_check check (
    status in ('submitted', 'admin_reviewed', 'archived')
  ),
  constraint staff_appraisals_employment_type_check check (
    employment_type in ('permanent', 'contract', 'temporary', 'casual', 'intern_nysc', 'other')
  ),
  constraint staff_appraisals_overall_rating_check check (
    overall_rating in ('5', '4', '3', '2', '1', 'NO')
  ),
  constraint staff_appraisals_duties_clear_check check (
    duties_clear is null or duties_clear in ('yes', 'partly', 'no')
  ),
  constraint staff_appraisals_resources_adequate_check check (
    resources_adequate is null or resources_adequate in ('yes', 'partly', 'no')
  )
);

create index if not exists staff_appraisals_year_status_idx
  on public.staff_appraisals(review_year desc, status, created_at desc);
create index if not exists staff_appraisals_subsidiary_idx
  on public.staff_appraisals(subsidiary_id);
create index if not exists staff_appraisals_department_idx
  on public.staff_appraisals(department_id);
create index if not exists staff_appraisals_staff_idx
  on public.staff_appraisals(staff_id);

drop trigger if exists set_staff_appraisals_updated_at on public.staff_appraisals;
create trigger set_staff_appraisals_updated_at
before update on public.staff_appraisals
for each row execute function public.set_updated_at();

alter table public.staff_appraisals enable row level security;

drop policy if exists staff_appraisals_select_reviewers on public.staff_appraisals;
create policy staff_appraisals_select_reviewers
on public.staff_appraisals
for select to authenticated
using (
  public.current_profile_role() in (
    'chairman',
    'managing_director',
    'director_of_administration',
    'human_resources',
    'general_manager'
  )
  or (
    public.current_profile_role() = 'executive_director'
    and exists (
      select 1
      from public.profiles p
      left join public.departments d on d.id = p.department_id
      where p.id = auth.uid()
        and coalesce(p.subsidiary_id, d.subsidiary_id) = staff_appraisals.subsidiary_id
    )
  )
);

drop policy if exists staff_appraisals_update_admin on public.staff_appraisals;
create policy staff_appraisals_update_admin
on public.staff_appraisals
for update to authenticated
using (
  public.current_profile_role() in ('director_of_administration', 'human_resources')
)
with check (
  public.current_profile_role() in ('director_of_administration', 'human_resources')
);

-- No public insert policy: /appraisal submits via service role in /api/appraisals.
