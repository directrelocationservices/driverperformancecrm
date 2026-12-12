-- File: supabase/migrations/20261212100000_improper_wrapping.sql
-- (NEW file)
-- =========================================================
-- Improper wrapping reports
--   * Reported by admins (office / customer service) or by a delivery
--     driver who receives the load. Any job can be reported, by job number.
--   * Counts against the lead driver of the job (admins can change it)
--   * At least 1 photo, issues picked from a list set in Settings
--   * Can be linked to a damage incident on the same job
--   * Points per report set in Settings → Driver scoring ("wrapping")
-- =========================================================

-- ---------- Issue list (Admin → Settings) ----------
alter table public.settings
  add column wrapping_issues jsonb not null default '[
    {"key":"tape_on_furniture","label":"Tape put directly on furniture"},
    {"key":"legs_not_covered","label":"Legs not covered"},
    {"key":"no_blankets","label":"No blankets"},
    {"key":"no_shrink_wrap","label":"No shrink wrap"},
    {"key":"loose_torn_wrap","label":"Loose or torn wrap"},
    {"key":"corners_not_padded","label":"Corners or edges not padded"}
  ]'::jsonb
  check (jsonb_typeof(wrapping_issues) = 'array' and jsonb_array_length(wrapping_issues) between 1 and 40);

create or replace function public.get_wrapping_issues()
returns jsonb
language sql stable security definer set search_path = public as $$
  select wrapping_issues from public.settings where id = 1
$$;
revoke execute on function public.get_wrapping_issues() from public, anon;
grant execute on function public.get_wrapping_issues() to authenticated;

-- ---------- Reports ----------
create table public.wrapping_reports (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id),
  items text not null check (char_length(items) between 2 and 300),
  -- issue keys from Settings; "other" needs other_note
  issues text[] not null check (cardinality(issues) between 1 and 40),
  other_note text check (other_note is null or char_length(other_note) <= 500),
  photo_paths text[] not null check (cardinality(photo_paths) between 1 and 10),
  found_on date not null,
  found_at text not null check (found_at in ('delivery', 'warehouse', 'carrier_handoff', 'customer')),
  attributed_driver_id uuid not null references public.profiles(id),
  damage_id uuid references public.damage_incidents(id),
  reported_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint wrapping_other_note_check check (not ('other' = any (issues)) or coalesce(char_length(trim(other_note)), 0) > 0)
);
create index wrapping_reports_job_idx on public.wrapping_reports (job_id);
create index wrapping_reports_driver_idx on public.wrapping_reports (attributed_driver_id, found_on);
create index wrapping_reports_found_idx on public.wrapping_reports (found_on desc);

-- Server-controlled fields. Drivers can't choose who it counts against or link a damage.
-- security definer: a delivery driver can't read another crew's job under RLS
create or replace function public.stamp_wrapping_report()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_lead uuid;
begin
  select driver_id into v_lead from public.jobs where id = new.job_id;
  if v_lead is null then raise exception 'Job not found'; end if;

  new.reported_by := coalesce(auth.uid(), new.reported_by);
  new.created_at := now();
  new.deleted_at := null;
  if auth.uid() is not null and not public.is_admin() then
    new.attributed_driver_id := v_lead;
    new.damage_id := null;
  else
    new.attributed_driver_id := coalesce(new.attributed_driver_id, v_lead);
  end if;
  if new.damage_id is not null and not exists (
    select 1 from public.damage_incidents where id = new.damage_id and job_id = new.job_id
  ) then
    raise exception 'Choose a damage on the same job';
  end if;
  return new;
end $$;
create trigger wrapping_reports_stamp before insert on public.wrapping_reports
  for each row execute function public.stamp_wrapping_report();

-- Record history (create, corrections, delete / restore)
create trigger wrapping_reports_audit after insert or update on public.wrapping_reports
  for each row execute function public.audit_row('wrapping');

alter table public.wrapping_reports enable row level security;

-- Admins see all. A driver sees the reports they made and the ones counted against them.
create policy wrapping_reports_select on public.wrapping_reports
  for select to authenticated
  using (
    public.is_admin()
    or (deleted_at is null and (reported_by = auth.uid() or attributed_driver_id = auth.uid()))
  );
create policy wrapping_reports_insert on public.wrapping_reports
  for insert to authenticated
  with check (public.is_admin() or public.app_role() = 'driver');
create policy wrapping_reports_admin_update on public.wrapping_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Admin: change who it counts against and / or link a damage (reason goes into the history)
create or replace function public.admin_update_wrapping(
  p_id uuid,
  p_attributed_driver_id uuid,
  p_damage_id uuid,
  p_reason text
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_job uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if coalesce(char_length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required'; end if;
  select job_id into v_job from public.wrapping_reports where id = p_id;
  if v_job is null then raise exception 'Record not found'; end if;
  if not exists (select 1 from public.profiles where id = p_attributed_driver_id and role = 'driver') then
    raise exception 'Choose a driver';
  end if;
  if p_damage_id is not null and not exists (
    select 1 from public.damage_incidents where id = p_damage_id and job_id = v_job
  ) then
    raise exception 'Choose a damage on the same job';
  end if;

  perform set_config('app.change_reason', trim(p_reason), true);
  update public.wrapping_reports
     set attributed_driver_id = p_attributed_driver_id,
         damage_id = p_damage_id
   where id = p_id;
  return v_job;
end $$;
grant execute on function public.admin_update_wrapping(uuid, uuid, uuid, text) to authenticated;

create or replace function public.admin_set_wrapping_deleted(p_id uuid, p_deleted boolean, p_reason text)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_job uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_deleted and coalesce(char_length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required'; end if;
  perform set_config('app.change_reason', coalesce(nullif(trim(p_reason), ''), 'Restored'), true);
  update public.wrapping_reports
     set deleted_at = case when p_deleted then now() else null end
   where id = p_id
  returning job_id into v_job;
  if v_job is null then raise exception 'Record not found'; end if;
  return v_job;
end $$;
grant execute on function public.admin_set_wrapping_deleted(uuid, boolean, text) to authenticated;

-- A delivery driver reports on a load from another crew: find any job by its number
-- (drivers can't read other drivers' jobs, so this returns only what the form needs)
create or replace function public.find_jobs_by_number(p_number text)
returns table (
  id uuid,
  job_number text,
  date date,
  origin text,
  destination text,
  lead_driver_id uuid,
  lead_driver_name text
)
language sql stable security definer set search_path = public as $$
  select j.id, j.job_number, j.date,
         j.origin_city || ', ' || j.origin_state,
         j.dest_city || ', ' || j.dest_state,
         j.driver_id, p.name
    from public.jobs j
    join public.profiles p on p.id = j.driver_id
   where public.app_role() in ('admin', 'driver')
     and char_length(trim(coalesce(p_number, ''))) >= 3
     and j.job_number ilike trim(p_number) || '%'
   order by (lower(j.job_number) = lower(trim(p_number))) desc, j.date desc
   limit 8
$$;
revoke execute on function public.find_jobs_by_number(text) from public, anon;
grant execute on function public.find_jobs_by_number(text) to authenticated;

-- ---------- Score: points per report ----------
alter table public.settings
  alter column scoring
  set default '{"baseScore":100,"clean":5,"violations":-10,"outOfService":-25,"washIntervalDays":14,"overdueWash":-5,"preTripNo":-2,"wrapping":-3}';
update public.settings set scoring = '{"wrapping":-3}'::jsonb || scoring;

-- ---------- Storage: wrapping/<user_id>/... in the fleet bucket ----------
drop policy if exists fleet_upload on storage.objects;
create policy fleet_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'fleet'
    and (storage.foldername(name))[1] in ('pre_trip', 'roadside', 'wash', 'docs', 'monthly', 'wrapping')
    and (public.is_admin() or (storage.foldername(name))[2] = auth.uid()::text)
  );

drop policy if exists fleet_read on storage.objects;
create policy fleet_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'fleet'
    and (
      public.is_admin()
      or (storage.foldername(name))[2] = auth.uid()::text
      -- a report an admin uploaded for this driver
      or exists (
        select 1 from public.roadside_inspections r
        where r.report_path = name and r.driver_id = auth.uid()
      )
      -- truck documents (any driver) and the driver's own documents uploaded by an admin
      or exists (
        select 1 from public.fleet_documents d
        where name = any (d.file_paths)
          and d.deleted_at is null
          and (d.driver_id = auth.uid() or (d.truck_id is not null and public.app_role() = 'driver'))
      )
      -- wrapping photos of a report counted against this driver
      or exists (
        select 1 from public.wrapping_reports w
        where name = any (w.photo_paths)
          and w.deleted_at is null
          and w.attributed_driver_id = auth.uid()
      )
    )
  );