-- File: supabase/migrations/20261213100000_carrier_drivers.sql
-- (NEW file)
-- =========================================================
-- Carrier drivers
--   * Each carrier has its own roster of drivers (no login).
--     Admins add / edit / deactivate them from the carrier's profile.
--   * Jobs, damages, reviews and carrier claims get an optional
--     "carrier driver". Blank on a damage / review / claim = the
--     driver set on the job. Blank everywhere = "unassigned".
--   * Wrapping corrected: a carrier driver fixed wrapping our crew got
--     wrong at pickup. One entry: a credit for the carrier driver AND a
--     linked improper wrapping report against the DRS lead driver.
--   * carrier_driver_stats(): per-driver numbers for the Drivers tab
--     (admins, or the carrier's own login, read-only)
--   * Points for the carrier driver score are in Settings → scoring
-- =========================================================

-- ---------- Roster ----------
create table public.carrier_drivers (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.carriers(id),
  name text not null check (char_length(trim(name)) between 2 and 120),
  phone text check (phone is null or char_length(phone) <= 40),
  unit_number text check (unit_number is null or char_length(unit_number) <= 40),
  active boolean not null default true,
  notes text check (notes is null or char_length(notes) <= 2000),
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index carrier_drivers_carrier_idx on public.carrier_drivers (carrier_id, name);
create unique index carrier_drivers_name_key on public.carrier_drivers (carrier_id, lower(trim(name)));

create trigger carrier_drivers_updated_at before update on public.carrier_drivers
  for each row execute function public.set_updated_at();

alter table public.carrier_drivers enable row level security;
create policy carrier_drivers_admin_all on public.carrier_drivers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- A carrier login sees its own roster (read-only)
create policy carrier_drivers_carrier_select on public.carrier_drivers
  for select to authenticated using (carrier_id = public.my_carrier_id());

-- ---------- "Carrier driver" on existing records ----------
alter table public.jobs add column carrier_driver_id uuid references public.carrier_drivers(id);
alter table public.damage_incidents add column carrier_driver_id uuid references public.carrier_drivers(id);
alter table public.reviews add column carrier_driver_id uuid references public.carrier_drivers(id);
alter table public.carrier_claims add column carrier_driver_id uuid references public.carrier_drivers(id);
create index jobs_carrier_driver_idx on public.jobs (carrier_driver_id) where carrier_driver_id is not null;
create index damage_carrier_driver_idx on public.damage_incidents (carrier_driver_id) where carrier_driver_id is not null;
create index reviews_carrier_driver_idx on public.reviews (carrier_driver_id) where carrier_driver_id is not null;
create index claims_carrier_driver_idx on public.carrier_claims (carrier_driver_id) where carrier_driver_id is not null;

-- The carrier driver must belong to the record's carrier.
-- Only admins set it. If an admin changes the carrier, a driver of the old one is cleared.
create or replace function public.check_carrier_driver()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_carrier uuid;
  v_changed boolean := false;
begin
  -- Drivers (and other non-admins) can't set or change it
  if auth.uid() is not null and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.carrier_driver_id := null;
    else
      new.carrier_driver_id := old.carrier_driver_id;
    end if;
    return new;
  end if;
  if new.carrier_driver_id is null then
    return new;
  end if;

  if tg_table_name = 'jobs' then
    v_carrier := case when new.delivered_by = 'partner' then new.carrier_id end;
    v_changed := tg_op = 'UPDATE' and (new.carrier_id, new.delivered_by) is distinct from (old.carrier_id, old.delivered_by);
  elsif tg_table_name = 'damage_incidents' then
    v_carrier := case when new.attributed_to = 'carrier' then new.carrier_id end;
    v_changed := tg_op = 'UPDATE' and (new.carrier_id, new.attributed_to) is distinct from (old.carrier_id, old.attributed_to);
  elsif tg_table_name = 'carrier_claims' then
    v_carrier := new.carrier_id;
    v_changed := tg_op = 'UPDATE' and new.carrier_id is distinct from old.carrier_id;
  elsif tg_table_name = 'reviews' then
    select case when j.delivered_by = 'partner' then j.carrier_id end
      into v_carrier from public.jobs j where j.id = new.job_id;
  end if;

  if not exists (
    select 1 from public.carrier_drivers cd
     where cd.id = new.carrier_driver_id and cd.carrier_id = v_carrier
  ) then
    if v_changed and new.carrier_driver_id is not distinct from old.carrier_driver_id then
      new.carrier_driver_id := null;
    else
      raise exception 'Choose a driver from this carrier';
    end if;
  end if;
  return new;
end $$;

create trigger jobs_carrier_driver before insert or update on public.jobs
  for each row execute function public.check_carrier_driver();
create trigger damage_carrier_driver before insert or update on public.damage_incidents
  for each row execute function public.check_carrier_driver();
create trigger reviews_carrier_driver before insert or update on public.reviews
  for each row execute function public.check_carrier_driver();
create trigger claims_carrier_driver before insert or update on public.carrier_claims
  for each row execute function public.check_carrier_driver();

-- Admin: set / clear the carrier driver on any record (goes into the record history)
create or replace function public.admin_set_carrier_driver(
  p_kind text,
  p_id uuid,
  p_carrier_driver_id uuid
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_job uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  perform set_config('app.change_reason', 'Carrier driver', true);
  if p_kind = 'job' then
    update public.jobs set carrier_driver_id = p_carrier_driver_id where id = p_id returning id into v_job;
  elsif p_kind = 'damage' then
    update public.damage_incidents set carrier_driver_id = p_carrier_driver_id where id = p_id returning job_id into v_job;
  elsif p_kind = 'review' then
    update public.reviews set carrier_driver_id = p_carrier_driver_id where id = p_id returning job_id into v_job;
  elsif p_kind = 'claim' then
    update public.carrier_claims set carrier_driver_id = p_carrier_driver_id where id = p_id returning job_id into v_job;
  else
    raise exception 'Not allowed';
  end if;
  if v_job is null then raise exception 'Record not found'; end if;
  return v_job;
end $$;
grant execute on function public.admin_set_carrier_driver(text, uuid, uuid) to authenticated;

-- ---------- Wrapping corrected (credit for the carrier driver) ----------
create table public.wrapping_corrections (
  id uuid primary key default gen_random_uuid(),
  carrier_id uuid not null references public.carriers(id),
  carrier_driver_id uuid not null references public.carrier_drivers(id),
  job_id uuid not null references public.jobs(id),
  items text not null check (char_length(items) between 2 and 300),
  description text not null check (char_length(trim(description)) between 3 and 1000),
  photo_paths text[] not null check (cardinality(photo_paths) between 1 and 10),
  corrected_on date not null,
  -- the improper wrapping report against our crew, created with it
  wrapping_report_id uuid not null references public.wrapping_reports(id),
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index wrapping_corrections_carrier_idx on public.wrapping_corrections (carrier_id, corrected_on desc);
create index wrapping_corrections_driver_idx on public.wrapping_corrections (carrier_driver_id);
create index wrapping_corrections_job_idx on public.wrapping_corrections (job_id);
create unique index wrapping_corrections_report_key on public.wrapping_corrections (wrapping_report_id);

create trigger wrapping_corrections_audit after insert or update on public.wrapping_corrections
  for each row execute function public.audit_row('wrapping_correction');

alter table public.wrapping_corrections enable row level security;
create policy wrapping_corrections_admin_all on public.wrapping_corrections
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy wrapping_corrections_carrier_select on public.wrapping_corrections
  for select to authenticated
  using (deleted_at is null and carrier_id = public.my_carrier_id());

-- One entry, both sides: the credit + the improper wrapping report against the DRS lead driver
create or replace function public.admin_create_wrapping_correction(
  p_job_id uuid,
  p_carrier_driver_id uuid,
  p_items text,
  p_issues text[],
  p_other_note text,
  p_description text,
  p_photo_paths text[],
  p_corrected_on date
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_carrier uuid;
  v_job_carrier uuid;
  v_report uuid;
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;

  select carrier_id into v_carrier
    from public.carrier_drivers where id = p_carrier_driver_id and active;
  if v_carrier is null then raise exception 'Choose an active driver from this carrier'; end if;

  select case when delivered_by = 'partner' then carrier_id end into v_job_carrier
    from public.jobs where id = p_job_id;
  if not found then raise exception 'Job not found'; end if;
  if v_job_carrier is distinct from v_carrier then
    raise exception 'This job is not a partner job for this carrier. Set the carrier on the job first.';
  end if;

  insert into public.wrapping_reports
    (job_id, items, issues, other_note, photo_paths, found_on, found_at)
  values
    (p_job_id, trim(p_items), p_issues, nullif(trim(coalesce(p_other_note, '')), ''),
     p_photo_paths, p_corrected_on, 'carrier_handoff')
  returning id into v_report;

  insert into public.wrapping_corrections
    (carrier_id, carrier_driver_id, job_id, items, description, photo_paths, corrected_on, wrapping_report_id)
  values
    (v_carrier, p_carrier_driver_id, p_job_id, trim(p_items), trim(p_description),
     p_photo_paths, p_corrected_on, v_report)
  returning id into v_id;

  return v_id;
end $$;
grant execute on function public.admin_create_wrapping_correction(uuid, uuid, text, text[], text, text, text[], date) to authenticated;

-- Delete / restore: both sides together
create or replace function public.admin_set_wrapping_correction_deleted(p_id uuid, p_deleted boolean, p_reason text)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_job uuid;
  v_report uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_deleted and coalesce(char_length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required'; end if;
  perform set_config('app.change_reason', coalesce(nullif(trim(p_reason), ''), 'Restored'), true);
  update public.wrapping_corrections
     set deleted_at = case when p_deleted then now() else null end
   where id = p_id
  returning job_id, wrapping_report_id into v_job, v_report;
  if v_job is null then raise exception 'Record not found'; end if;
  update public.wrapping_reports
     set deleted_at = case when p_deleted then now() else null end
   where id = v_report;
  return v_job;
end $$;
grant execute on function public.admin_set_wrapping_correction_deleted(uuid, boolean, text) to authenticated;

-- ---------- Drivers tab numbers ----------
-- One row per carrier driver, plus one row with carrier_driver_id = null ("unassigned").
-- Dates are job dates. Admins see any carrier; a carrier login only its own.
create or replace function public.carrier_driver_stats(p_carrier_id uuid, p_from date, p_to date)
returns table (
  carrier_driver_id uuid,
  jobs integer,
  damages integer,
  damage_cost numeric,
  negative_reviews integer,
  positive_reviews integer,
  on_time_known integer,
  on_time_yes integer,
  wrapping_corrections integer
)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not (public.is_admin() or coalesce(p_carrier_id = public.my_carrier_id(), false)) then
    raise exception 'Not allowed';
  end if;

  return query
  with j as (
    select id, date, carrier_driver_id as cd, on_time_delivery
      from public.jobs
     where delivered_by = 'partner' and carrier_id = p_carrier_id
       and (p_from is null or date >= p_from) and (p_to is null or date <= p_to)
  ),
  dmg as (
    select coalesce(d.carrier_driver_id, j2.carrier_driver_id) as cd, d.estimated_cost as cost
      from public.damage_incidents d
      join public.jobs j2 on j2.id = d.job_id
     where d.attributed_to = 'carrier' and d.carrier_id = p_carrier_id and d.deleted_at is null
       and (p_from is null or j2.date >= p_from) and (p_to is null or j2.date <= p_to)
    union all
    select coalesce(c.carrier_driver_id, j2.carrier_driver_id), c.claim_amount
      from public.carrier_claims c
      join public.jobs j2 on j2.id = c.job_id
     where c.carrier_id = p_carrier_id and c.deleted_at is null
       and (p_from is null or j2.date >= p_from) and (p_to is null or j2.date <= p_to)
  ),
  rev as (
    select coalesce(r.carrier_driver_id, j.cd) as cd, r.stars
      from public.reviews r
      join j on j.id = r.job_id
     where r.deleted_at is null and r.counts_for_driver
  ),
  wc as (
    select w.carrier_driver_id as cd
      from public.wrapping_corrections w
      join public.jobs j2 on j2.id = w.job_id
     where w.carrier_id = p_carrier_id and w.deleted_at is null
       and (p_from is null or j2.date >= p_from) and (p_to is null or j2.date <= p_to)
  ),
  ids as (
    select id as cd from public.carrier_drivers where carrier_id = p_carrier_id
    union select null::uuid
  )
  select ids.cd,
         (select count(*)::int from j where j.cd is not distinct from ids.cd),
         (select count(*)::int from dmg where dmg.cd is not distinct from ids.cd),
         (select coalesce(sum(dmg.cost), 0) from dmg where dmg.cd is not distinct from ids.cd),
         (select count(*)::int from rev where rev.cd is not distinct from ids.cd and rev.stars <= 2),
         (select count(*)::int from rev where rev.cd is not distinct from ids.cd and rev.stars >= 4),
         (select count(*)::int from j where j.cd is not distinct from ids.cd and j.on_time_delivery is not null),
         (select count(*)::int from j where j.cd is not distinct from ids.cd and j.on_time_delivery),
         (select count(*)::int from wc where wc.cd is not distinct from ids.cd)
    from ids;
end $$;
revoke execute on function public.carrier_driver_stats(uuid, date, date) from public, anon;
grant execute on function public.carrier_driver_stats(uuid, date, date) to authenticated;

-- ---------- Score points for carrier drivers ----------
alter table public.settings
  alter column scoring
  set default '{"baseScore":100,"clean":5,"violations":-10,"outOfService":-25,"washIntervalDays":14,"overdueWash":-5,"preTripNo":-2,"wrapping":-3,"carrierDamage":-10,"carrierNegativeReview":-5,"carrierPositiveReview":2,"carrierLate":-2,"wrappingCorrected":3}';
update public.settings
   set scoring = '{"carrierDamage":-10,"carrierNegativeReview":-5,"carrierPositiveReview":2,"carrierLate":-2,"wrappingCorrected":3}'::jsonb || scoring;