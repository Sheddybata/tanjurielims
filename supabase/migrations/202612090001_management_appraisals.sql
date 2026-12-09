-- Add support for the separate Management & Administrator Appraisal Form (2026)
-- Run in Supabase SQL Editor after 202612080001_staff_appraisals.sql.

alter table public.staff_appraisals
  add column if not exists appraisal_type text not null default 'staff',
  add column if not exists position_category text,
  add column if not exists management_summary jsonb not null default '{}'::jsonb;

alter table public.staff_appraisals
  drop constraint if exists staff_appraisals_type_check;

alter table public.staff_appraisals
  add constraint staff_appraisals_type_check
  check (appraisal_type in ('staff', 'management'));

create index if not exists staff_appraisals_type_year_idx
  on public.staff_appraisals(appraisal_type, review_year desc, created_at desc);

-- Tighten RLS so General Managers do not view Management & Administrator appraisals
drop policy if exists staff_appraisals_select_reviewers on public.staff_appraisals;
create policy staff_appraisals_select_reviewers
on public.staff_appraisals
for select to authenticated
using (
  public.current_profile_role() in (
    'chairman',
    'managing_director',
    'director_of_administration',
    'human_resources'
  )
  or (
    public.current_profile_role() = 'general_manager'
    and appraisal_type = 'staff'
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
