-- 2026 Annual Management and Administrative Report Form (/annual-report)
-- Hybrid model: works via public shareable link (with Reference Code + 4-digit View PIN
-- so submitters can view their own entries anytime) AND auto-syncs to IMS accounts when logged in.
-- Includes optional supporting financial record uploads (Section 6) and DOA / Management Review.

create extension if not exists "pgcrypto";

create table if not exists public.annual_reports (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique,
  view_pin text not null,
  report_year integer not null default 2026,
  reporting_period text not null default 'Annual',
  period_covered text not null default 'January 2026 – December 2026',
  status text not null default 'submitted',

  -- Officer & Unit Identification
  submitted_by_user_id uuid references public.profiles(id) on delete set null,
  staff_id uuid references public.staff(id) on delete set null,
  is_unlisted_officer boolean not null default false,
  officer_name text not null,
  designation text not null,
  subsidiary_id uuid references public.subsidiaries(id) on delete set null,
  department_id uuid references public.departments(id) on delete set null,
  subsidiary_name text,
  department_name text,
  unit_label text,
  location text,
  submission_date date not null default current_date,
  submitted_to text not null default 'Office of the Director of Administration',

  -- Section 1: Executive Summary
  executive_summary text not null,

  -- Section 2: Key Activities and Assignments Undertaken
  key_activities jsonb not null default '[]'::jsonb,

  -- Section 3: Achievements and Performance
  achievements jsonb not null default '[]'::jsonb,

  -- Section 4: Staff and Personnel Management
  has_supervised_staff boolean not null default true,
  staff_performance_summary text,
  staff_issues text,

  -- Section 5: Operational and Administrative Activities
  operations_activities jsonb not null default '[]'::jsonb,

  -- Section 6: Financial and Resource Management (+ optional supporting attachments)
  financial_resources jsonb not null default '[]'::jsonb,
  financial_notes text,
  attachments jsonb not null default '[]'::jsonb,

  -- Section 7: Challenges and Constraints
  challenges jsonb not null default '[]'::jsonb,

  -- Section 8: Compliance and Implementation of Management Directives
  compliance_directives jsonb not null default '[]'::jsonb,

  -- Section 9: Recommendations and Areas for Improvement
  recommendations jsonb not null default '[]'::jsonb,

  -- Section 10: Plan and Priorities for the Next Reporting Period (2027)
  next_period_plan jsonb not null default '[]'::jsonb,

  -- Section 11: Management Support and Approvals Required
  management_support jsonb not null default '[]'::jsonb,

  -- Section 12: Conclusion
  conclusion text not null,

  -- Declaration and Sign-off
  declaration_confirmed boolean not null default true,
  declarant_name text not null,
  declarant_designation text not null,
  declarant_date date not null default current_date,

  -- Management / Administration Review (completed in IMS)
  admin_review jsonb not null default '{}'::jsonb,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint annual_reports_status_check check (
    status in ('submitted', 'reviewed', 'archived')
  )
);

create index if not exists annual_reports_year_status_idx
  on public.annual_reports(report_year desc, status, created_at desc);
create index if not exists annual_reports_subsidiary_idx
  on public.annual_reports(subsidiary_id);
create index if not exists annual_reports_department_idx
  on public.annual_reports(department_id);
create index if not exists annual_reports_submitter_idx
  on public.annual_reports(submitted_by_user_id);
create index if not exists annual_reports_ref_idx
  on public.annual_reports(upper(reference_code));

drop trigger if exists set_annual_reports_updated_at on public.annual_reports;
create trigger set_annual_reports_updated_at
before update on public.annual_reports
for each row execute function public.set_updated_at();

alter table public.annual_reports enable row level security;

drop policy if exists "annual_reports_read_authorized" on public.annual_reports;
create policy "annual_reports_read_authorized"
on public.annual_reports for select
using (
  submitted_by_user_id = auth.uid()
  or exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (
        p.role in ('chairman', 'managing_director', 'director_of_administration', 'human_resources')
        or (
          p.role = 'executive_director'
          and (p.subsidiary_id is null or p.subsidiary_id = annual_reports.subsidiary_id)
        )
      )
  )
);

drop policy if exists "annual_reports_update_reviewers" on public.annual_reports;
create policy "annual_reports_update_reviewers"
on public.annual_reports for update
using (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and (
        p.role in ('chairman', 'managing_director', 'director_of_administration', 'human_resources')
        or (
          p.role = 'executive_director'
          and (p.subsidiary_id is null or p.subsidiary_id = annual_reports.subsidiary_id)
        )
      )
  )
);

-- Storage bucket for Section 6 supporting financial & resource records (10 MB per file, private)
insert into storage.buckets (id, name, public, file_size_limit)
values ('annual-report-attachments', 'annual-report-attachments', false, 10485760)
on conflict (id) do nothing;
