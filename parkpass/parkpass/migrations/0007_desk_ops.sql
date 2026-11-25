-- Overlap checks, permit expiry, and a short history of staff actions.

do $$
declare
  cname text;
begin
  select con.conname into cname
  from pg_constraint con
  where con.conrelid = 'applications'::regclass
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%pending%accepted%rejected%'
    and pg_get_constraintdef(con.oid) not ilike '%ended%';
  if cname is not null then
    execute format('alter table applications drop constraint %I', cname);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'applications'::regclass
      and conname = 'applications_status_check'
  ) then
    alter table applications add constraint applications_status_check
      check (status in ('pending', 'accepted', 'rejected', 'ended'));
  end if;
end $$;

create table if not exists application_events (
  id bigserial primary key,
  application_id text not null references applications (id) on delete cascade,
  actor_id text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists application_events_app_idx
  on application_events (application_id, created_at);

alter table application_events enable row level security;

drop policy if exists application_events_read on application_events;
create policy application_events_read on application_events for select
  using (
    public.is_staff(current_setting('app.user_id', true))
    or exists (
      select 1 from applications a
      where a.id = application_id
        and a.user_id = current_setting('app.user_id', true)
    )
  );

revoke all on table application_events from public;
grant select on table application_events to public;

create or replace function log_application_event(
  p_id text,
  p_actor text,
  p_action text,
  p_detail text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into application_events (application_id, actor_id, action, detail)
  values (p_id, nullif(btrim(coalesce(p_actor, '')), ''), p_action, nullif(btrim(coalesce(p_detail, '')), ''));
end;
$fn$;

create or replace function applications_log_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  perform log_application_event(new.id, new.user_id, 'submitted', null);
  return new;
end;
$fn$;

drop trigger if exists applications_log_insert on applications;
create trigger applications_log_insert
  after insert on applications
  for each row execute function applications_log_insert();

create or replace function expire_permits()
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  rec record;
  n integer := 0;
  today date := (timezone('Asia/Kuala_Lumpur', now()))::date;
begin
  perform set_config('app.admin_update', '1', true);
  for rec in
    select id, slot_id from applications
    where status = 'accepted' and end_date is not null and end_date < today
  loop
    update applications set status = 'ended' where id = rec.id;
    if rec.slot_id is not null then
      update slots set status = 'available'
      where id = rec.slot_id
        and status = 'occupied'
        and not exists (
          select 1 from applications a
          where a.slot_id = rec.slot_id and a.status in ('pending', 'accepted')
        );
    end if;
    perform log_application_event(rec.id, null, 'ended', 'Rental end date passed');
    n := n + 1;
  end loop;
  return n;
end;
$fn$;

create or replace function validate_application_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.full_name is null or length(btrim(new.full_name)) < 2 or length(btrim(new.full_name)) > 120 then
    raise exception 'PARKPASS: Full name is required';
  end if;
  if new.phone is null or length(btrim(new.phone)) < 7 or length(btrim(new.phone)) > 30
     or btrim(new.phone) !~ '^[0-9+()[:space:]-]+$' then
    raise exception 'PARKPASS: Enter a valid phone number';
  end if;
  if new.address is null or length(btrim(new.address)) < 5 or length(btrim(new.address)) > 300 then
    raise exception 'PARKPASS: Address is required';
  end if;
  if new.vehicle_plate is null or length(btrim(new.vehicle_plate)) < 2 or length(btrim(new.vehicle_plate)) > 20 then
    raise exception 'PARKPASS: Vehicle plate is required';
  end if;
  if new.vehicle_model is null or length(btrim(new.vehicle_model)) < 1 or length(btrim(new.vehicle_model)) > 80 then
    raise exception 'PARKPASS: Vehicle model is required';
  end if;
  if new.vehicle_color is null or length(btrim(new.vehicle_color)) < 1 or length(btrim(new.vehicle_color)) > 40 then
    raise exception 'PARKPASS: Vehicle color is required';
  end if;
  if new.start_date is null or new.end_date is null then
    raise exception 'PARKPASS: Enter a real calendar date';
  end if;
  if new.end_date < new.start_date then
    raise exception 'PARKPASS: End date must be on or after the start date';
  end if;
  if new.licence_path is null or new.licence_path not like new.user_id || '/licence/%' then
    raise exception 'PARKPASS: Driving licence is required';
  end if;
  if new.insurance_path is null or new.insurance_path not like new.user_id || '/insurance/%' then
    raise exception 'PARKPASS: Vehicle insurance is required';
  end if;
  if new.road_tax_path is null or new.road_tax_path not like new.user_id || '/road_tax/%' then
    raise exception 'PARKPASS: Road tax is required';
  end if;
  if new.ic_path is null or new.ic_path not like new.user_id || '/ic/%' then
    raise exception 'PARKPASS: Identification card is required';
  end if;
  if new.licence_path = new.insurance_path
     or new.licence_path = new.road_tax_path
     or new.licence_path = new.ic_path
     or new.insurance_path = new.road_tax_path
     or new.insurance_path = new.ic_path
     or new.road_tax_path = new.ic_path then
    raise exception 'PARKPASS: Upload each document separately';
  end if;
  if not exists (
    select 1 from storage_objects where path = new.licence_path and owner_id = new.user_id
  ) or not exists (
    select 1 from storage_objects where path = new.insurance_path and owner_id = new.user_id
  ) or not exists (
    select 1 from storage_objects where path = new.road_tax_path and owner_id = new.user_id
  ) or not exists (
    select 1 from storage_objects where path = new.ic_path and owner_id = new.user_id
  ) then
    raise exception 'PARKPASS: A required document is missing';
  end if;

  new.full_name := btrim(new.full_name);
  new.phone := btrim(new.phone);
  new.address := btrim(new.address);
  new.vehicle_plate := upper(btrim(new.vehicle_plate));
  new.vehicle_model := btrim(new.vehicle_model);
  new.vehicle_color := btrim(new.vehicle_color);
  new.slot_id := null;
  new.status := 'pending';
  new.payment_status := 'unpaid';
  new.payment_amount := null;
  new.receipt_path := null;
  new.letter_path := null;
  new.updated_at := now();

  if exists (
    select 1 from applications a
    where a.status in ('pending', 'accepted')
      and a.end_date >= new.start_date
      and a.start_date <= new.end_date
      and (a.user_id = new.user_id or a.vehicle_plate = new.vehicle_plate)
  ) then
    raise exception 'PARKPASS: This plate or account already has a permit covering those dates';
  end if;

  return new;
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
declare
  app applications%rowtype;
  amt numeric;
  chosen text;
  bay text;
  detail text;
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
    update applications set status = 'rejected' where id = p_id;
    perform log_application_event(p_id, p_actor, 'rejected', null);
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
