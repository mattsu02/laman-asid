-- Staff give a reason when they reject a parking application.
--
-- 1. applications.reject_reason holds it; the applicant sees it on
--    My applications and in the rejection email, staff see it on the desk.
-- 2. admin_update_application() gains p_reason. Reject now requires one
--    (1-500 characters) and also writes it into the activity history.
-- 3. The old six-argument signature stays as a thin wrapper, so a deploy that
--    is still serving the previous build keeps working until it is swapped;
--    a reject through it fails with "Write a reason for the applicant".
-- 4. The 30-day purge already blanks personal details; a trigger now blanks
--    the reason and its history line at the same moment, since staff may
--    have written personal details into it.

alter table applications add column if not exists reject_reason text;

create or replace function admin_update_application(
  p_actor text,
  p_id text,
  p_action text,
  p_amount text,
  p_letter_path text,
  p_slot_id text,
  p_reason text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  app applications%rowtype;
  amt numeric;
  chosen text;
  bay text;
  detail text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  select * into app from applications where id = p_id;
  if not found then
    raise exception 'PARKPASS: Application not found';
  end if;
  perform set_config('app.admin_update', '1', true);
  chosen := nullif(btrim(coalesce(p_slot_id, '')), '');

  if p_action = 'accept' then
    if app.status <> 'pending' then
      raise exception 'PARKPASS: Only pending applications can be accepted';
    end if;
    if exists (
      select 1 from applications a
      where a.id <> p_id
        and a.status in ('pending', 'accepted')
        and a.end_date >= app.start_date
        and a.start_date <= app.end_date
        and (a.user_id = app.user_id or a.vehicle_plate = app.vehicle_plate)
    ) then
      raise exception 'PARKPASS: This plate or account already has a permit covering those dates';
    end if;
    if p_amount is not null and btrim(p_amount) <> '' then
      begin
        amt := btrim(p_amount)::numeric;
      exception when others then
        raise exception 'PARKPASS: Enter a valid amount in RM';
      end;
      if amt < 0 or amt > 100000 or amt <> round(amt, 2) then
        raise exception 'PARKPASS: Enter a valid amount in RM';
      end if;
    else
      amt := null;
    end if;
    if chosen is not null then
      if not exists (
        select 1 from slots where id = chosen and status = 'available'
      ) or exists (
        select 1 from applications
        where slot_id = chosen and status in ('pending', 'accepted') and id <> p_id
      ) then
        raise exception 'PARKPASS: Slot not available';
      end if;
    end if;
    update applications
      set status = 'accepted',
          slot_id = chosen,
          payment_status = 'unpaid',
          payment_amount = amt
      where id = p_id;
    if chosen is not null then
      update slots set status = 'occupied' where id = chosen;
      select code into bay from slots where id = chosen;
    end if;
    detail := concat_ws(' · ',
      coalesce(bay, 'No bay yet'),
      case when amt is not null then 'RM ' || to_char(amt, 'FM999999990.00') else null end
    );
    perform log_application_event(p_id, p_actor, 'accepted', detail);
  elsif p_action = 'assign_slot' then
    if app.status <> 'accepted' then
      raise exception 'PARKPASS: Only accepted applications can be assigned a bay';
    end if;
    if chosen is null then
      raise exception 'PARKPASS: Choose a parking bay';
    end if;
    if chosen is distinct from app.slot_id then
      if not exists (
        select 1 from slots where id = chosen and status = 'available'
      ) or exists (
        select 1 from applications
        where slot_id = chosen and status in ('pending', 'accepted') and id <> p_id
      ) then
        raise exception 'PARKPASS: Slot not available';
      end if;
      update applications set slot_id = chosen where id = p_id;
      if app.slot_id is not null then
        update slots set status = 'available'
        where id = app.slot_id and status = 'occupied';
      end if;
      update slots set status = 'occupied' where id = chosen;
      select code into bay from slots where id = chosen;
      perform log_application_event(p_id, p_actor, 'bay_assigned', bay);
    end if;
  elsif p_action = 'reject' then
    if app.status <> 'pending' then
      raise exception 'PARKPASS: Only pending applications can be rejected';
    end if;
    if v_reason is null then
      raise exception 'PARKPASS: Write a reason for the applicant';
    end if;
    if length(v_reason) > 500 then
      raise exception 'PARKPASS: Keep the reason to 500 characters or fewer';
    end if;
    update applications set status = 'rejected', reject_reason = v_reason where id = p_id;
    perform log_application_event(p_id, p_actor, 'rejected', v_reason);
  elsif p_action = 'set_amount' then
    if app.status <> 'accepted' or app.payment_status = 'paid' then
      raise exception 'PARKPASS: Amount can only be set before payment is confirmed';
    end if;
    begin
      amt := btrim(p_amount)::numeric;
    exception when others then
      raise exception 'PARKPASS: Enter a valid amount in RM';
    end;
    if amt < 0 or amt > 100000 or amt <> round(amt, 2) then
      raise exception 'PARKPASS: Enter a valid amount in RM';
    end if;
    update applications set payment_amount = amt where id = p_id;
    perform log_application_event(p_id, p_actor, 'amount_set', 'RM ' || to_char(amt, 'FM999999990.00'));
  elsif p_action = 'mark_paid' then
    if app.status <> 'accepted' then
      raise exception 'PARKPASS: Only accepted applications can be marked paid';
    end if;
    if app.payment_status <> 'pending_verification' or app.receipt_path is null then
      raise exception 'PARKPASS: A receipt must be uploaded before payment is confirmed';
    end if;
    update applications set payment_status = 'paid' where id = p_id;
    perform log_application_event(p_id, p_actor, 'marked_paid', null);
  elsif p_action = 'attach_letter' then
    if app.payment_status <> 'paid' then
      raise exception 'PARKPASS: Upload the approval letter only after payment is confirmed';
    end if;
    if p_letter_path is null or p_letter_path not like 'letters/' || app.user_id || '/%' then
      raise exception 'PARKPASS: Invalid approval letter';
    end if;
    if not exists (select 1 from storage_objects where path = p_letter_path) then
      raise exception 'PARKPASS: Approval letter file is missing';
    end if;
    update applications set letter_path = p_letter_path where id = p_id;
    perform log_application_event(p_id, p_actor, 'letter_uploaded', null);
  else
    raise exception 'PARKPASS: Unknown action';
  end if;
end;
$fn$;

create or replace function admin_update_application(
  p_actor text,
  p_id text,
  p_action text,
  p_amount text,
  p_letter_path text,
  p_slot_id text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  perform admin_update_application(p_actor, p_id, p_action, p_amount, p_letter_path, p_slot_id, null::text);
end;
$fn$;

create or replace function applications_clear_reason_on_purge()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.purged_at is not null and old.purged_at is null then
    new.reject_reason := null;
    update application_events
      set detail = null
      where application_id = new.id and action = 'rejected';
  end if;
  return new;
end;
$fn$;

drop trigger if exists applications_clear_reason_on_purge on applications;
create trigger applications_clear_reason_on_purge
  before update on applications
  for each row execute function applications_clear_reason_on_purge();
