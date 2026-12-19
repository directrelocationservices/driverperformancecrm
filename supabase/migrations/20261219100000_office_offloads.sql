-- File: supabase/migrations/20261219100000_office_offloads.sql
-- (NEW file)
-- =========================================================
-- Offloads entered by the office (admins)
--   * for jobs added by the office, or when the driver didn't do it in the app
--   * no GPS: the admin types the location (address)
--   * the admin enters the offload date and time, and can correct it later
--     (with a reason, kept in the history)
--   * tagged "Entered by office"; who entered it is created_by
-- Driver offloads work exactly as before (GPS, server time, locked).
-- =========================================================

alter table public.offloads
  add column entered_by_office boolean not null default false;

alter table public.offloads
  add constraint offloads_office_address_check
  check (not entered_by_office or address is not null);

-- ---------- New records ----------
create or replace function public.stamp_offload()
returns trigger language plpgsql set search_path = public as $$
begin
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.received_at_server := now();   -- never trust the phone's clock
  new.locked := true;
  new.deleted_at := null;

  if new.entered_by_office and public.is_admin() then
    -- Office entry: the typed location and the offload time the admin entered
    new.address := nullif(trim(coalesce(new.address, '')), '');
    new.lat := null;
    new.lng := null;
    new.accuracy := null;
    new.synced_offline := false;
  else
    new.entered_by_office := false;
    new.address := null;             -- filled in by the server from the GPS
  end if;
  return new;
end $$;

-- ---------- Corrections ----------
-- Driver offloads: evidence never changes.
-- Office offloads: the offload time and the typed location can be corrected with a reason.
create or replace function public.guard_offload_update()
returns trigger language plpgsql set search_path = public as $$
declare
  v_reason text := nullif(current_setting('app.change_reason', true), '');
begin
  if new.job_id is distinct from old.job_id
     or new.photo_paths is distinct from old.photo_paths
     or new.received_at_server is distinct from old.received_at_server
     or new.synced_offline is distinct from old.synced_offline
     or new.lat is distinct from old.lat
     or new.lng is distinct from old.lng
     or new.accuracy is distinct from old.accuracy
     or new.created_by is distinct from old.created_by
     or new.locked is distinct from old.locked
     or new.entered_by_office is distinct from old.entered_by_office then
    raise exception 'Evidence on a locked record cannot be changed';
  end if;

  if not old.entered_by_office then
    if new.captured_at_device is distinct from old.captured_at_device then
      raise exception 'Evidence on a locked record cannot be changed';
    end if;
    -- The server fills in the address once (service key, no user)
    if new.address is distinct from old.address
       and not (auth.uid() is null and old.address is null) then
      raise exception 'Evidence on a locked record cannot be changed';
    end if;
  elsif (new.captured_at_device, new.address) is distinct from (old.captured_at_device, old.address)
        and v_reason is null then
    raise exception 'A reason is required to correct this record';
  end if;

  if (new.destination, new.storage_facility, new.storage_address, new.storage_unit,
      new.carrier_id, new.note, new.forms)
     is distinct from
     (old.destination, old.storage_facility, old.storage_address, old.storage_unit,
      old.carrier_id, old.note, old.forms)
     and v_reason is null then
    raise exception 'A reason is required to correct this record';
  end if;

  if old.deleted_at is null and new.deleted_at is not null and v_reason is null then
    raise exception 'A reason is required to delete this record';
  end if;

  return new;
end $$;

-- Log every change to an office offload (its address is typed, not filled in by the server)
drop trigger if exists offloads_audit_update on public.offloads;
create trigger offloads_audit_update after update on public.offloads
  for each row when (old.address is not distinct from new.address or old.entered_by_office)
  execute function public.audit_row('offload');

-- Correction now also takes the offload time and location (used only for office offloads)
drop function if exists public.admin_correct_offload(uuid, text, text, text, text, uuid, text, jsonb, text);
create or replace function public.admin_correct_offload(
  p_id uuid,
  p_destination text,
  p_storage_facility text,
  p_storage_address text,
  p_storage_unit text,
  p_carrier_id uuid,
  p_note text,
  p_forms jsonb,
  p_reason text,
  p_offloaded_at timestamptz,
  p_address text
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_job uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if coalesce(char_length(trim(p_reason)), 0) < 3 then raise exception 'A reason is required'; end if;

  perform set_config('app.change_reason', trim(p_reason), true);

  update public.offloads
     set destination = p_destination,
         storage_facility = nullif(trim(coalesce(p_storage_facility, '')), ''),
         storage_address = nullif(trim(coalesce(p_storage_address, '')), ''),
         storage_unit = nullif(trim(coalesce(p_storage_unit, '')), ''),
         carrier_id = p_carrier_id,
         note = nullif(trim(coalesce(p_note, '')), ''),
         forms = coalesce(p_forms, forms),
         captured_at_device = case
           when entered_by_office and p_offloaded_at is not null then p_offloaded_at
           else captured_at_device end,
         address = case
           when entered_by_office and nullif(trim(coalesce(p_address, '')), '') is not null
             then left(trim(p_address), 300)
           else address end
   where id = p_id
  returning job_id into v_job;

  if v_job is null then raise exception 'Record not found'; end if;
  return v_job;
end $$;

grant execute on function public.admin_correct_offload(uuid, text, text, text, text, uuid, text, jsonb, text, timestamptz, text) to authenticated;