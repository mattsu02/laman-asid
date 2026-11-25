-- Applicants no longer choose a bay. Staff assign slot_id when they accept.
-- Rental has an end date, and an identification-card copy is required.

alter table applications alter column slot_id drop not null;
alter table applications add column if not exists end_date date;
alter table applications add column if not exists ic_path text;

create or replace function validate_application_insert()
returns trigger
language plpgsql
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
  return new;
end;
$fn$;

create or replace function applications_block_direct_write()
returns trigger
language plpgsql
as $fn$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.admin_update', true) = '1' then
      return old;
    end if;
    raise exception 'PARKPASS: Direct updates to applications are not allowed';
  end if;

  if current_setting('app.receipt_update', true) = '1' then
    if new.user_id is distinct from old.user_id
      or new.slot_id is distinct from old.slot_id
      or new.status is distinct from old.status
      or new.payment_amount is distinct from old.payment_amount
      or new.letter_path is distinct from old.letter_path
      or new.full_name is distinct from old.full_name
      or new.phone is distinct from old.phone
      or new.address is distinct from old.address
      or new.vehicle_plate is distinct from old.vehicle_plate
      or new.vehicle_model is distinct from old.vehicle_model
      or new.vehicle_color is distinct from old.vehicle_color
      or new.start_date is distinct from old.start_date
      or new.end_date is distinct from old.end_date
      or new.licence_path is distinct from old.licence_path
      or new.insurance_path is distinct from old.insurance_path
      or new.road_tax_path is distinct from old.road_tax_path
      or new.ic_path is distinct from old.ic_path
    then
      raise exception 'PARKPASS: Applicants cannot change application fields';
    end if;
    if old.payment_status = 'paid' then
      raise exception 'PARKPASS: Payment already confirmed';
    end if;
    if new.payment_status is distinct from 'pending_verification' then
      raise exception 'PARKPASS: Invalid payment transition';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if current_setting('app.admin_update', true) = '1' then
    new.updated_at := now();
    return new;
  end if;

  raise exception 'PARKPASS: Direct updates to applications are not allowed';
end;
$fn$;

drop function if exists admin_update_application(text, text, text, text, text);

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
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  select * into app from applications where id = p_id;
  if not found then
    raise exception 'PARKPASS: Application not found';
  end if;
  perform set_config('app.admin_update', '1', true);

  if p_action = 'accept' then
    if app.status <> 'pending' then
      raise exception 'PARKPASS: Only pending applications can be accepted';
    end if;
    if p_slot_id is null or btrim(p_slot_id) = '' then
      raise exception 'PARKPASS: Choose a parking bay';
    end if;
    if not exists (
      select 1 from slots where id = p_slot_id and status = 'available'
    ) or exists (
      select 1 from applications
      where slot_id = p_slot_id
        and status in ('pending', 'accepted')
        and id <> p_id
    ) then
      raise exception 'PARKPASS: Slot not available';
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
    update applications
      set status = 'accepted',
          slot_id = p_slot_id,
          payment_status = 'unpaid',
          payment_amount = amt
      where id = p_id;
    update slots set status = 'occupied' where id = p_slot_id;
  elsif p_action = 'reject' then
    if app.status <> 'pending' then
      raise exception 'PARKPASS: Only pending applications can be rejected';
    end if;
    update applications
      set status = 'rejected'
      where id = p_id;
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
    update applications
      set payment_amount = amt
      where id = p_id;
  elsif p_action = 'mark_paid' then
    if app.status <> 'accepted' then
      raise exception 'PARKPASS: Only accepted applications can be marked paid';
    end if;
    if app.payment_status <> 'pending_verification' or app.receipt_path is null then
      raise exception 'PARKPASS: A receipt must be uploaded before payment is confirmed';
    end if;
    update applications
      set payment_status = 'paid'
      where id = p_id;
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
    update applications
      set letter_path = p_letter_path
      where id = p_id;
  else
    raise exception 'PARKPASS: Unknown action';
  end if;
end;
$fn$;
