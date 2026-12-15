-- Hardening pass.
--
-- 1. plate_key(): compare plates ignoring spaces/punctuation, so "ABC 1234" and
--    "ABC1234" are the same car in the overlapping-permit check.
-- 2. validate_application_insert(): start date cannot be in the past (Kuala
--    Lumpur time), a rental is at most 365 days after its start, plates are
--    compared with plate_key().
-- 3. purge_old_application_data(): also purges never-reviewed ("pending")
--    applications 30 days after their end date, and deletes uploaded documents
--    that were never attached to an application (failed or abandoned submits)
--    after 24 hours.
-- 4. expire_permits(): no longer runs the purge on every read; the daily cron
--    (/api/ending-notices) does it.
-- 5. admin_bootstrap: optional allow-list of emails that may become the first
--    admin. Empty table keeps the old behaviour (first account is admin).

create or replace function plate_key(p text)
returns text
language sql
immutable
as $fn$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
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
  if new.vehicle_plate is null or length(btrim(new.vehicle_plate)) < 2 or length(btrim(new.vehicle_plate)) > 20
     or length(public.plate_key(new.vehicle_plate)) < 2 then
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
  if new.start_date < (timezone('Asia/Kuala_Lumpur', now()))::date then
    raise exception 'PARKPASS: Start date cannot be in the past';
  end if;
  if new.end_date - new.start_date > 365 then
    raise exception 'PARKPASS: A rental can be at most 12 months';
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
  new.vehicle_plate := upper(regexp_replace(btrim(new.vehicle_plate), '\s+', ' ', 'g'));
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
      and (a.user_id = new.user_id or public.plate_key(a.vehicle_plate) = public.plate_key(new.vehicle_plate))
  ) then
    raise exception 'PARKPASS: This plate or account already has a permit covering those dates';
  end if;

  return new;
end;
$fn$;

create table if not exists admin_bootstrap (
  email text primary key
);
alter table admin_bootstrap enable row level security;
revoke all on table admin_bootstrap from public;

create or replace function ensure_user_role(p_user_id text)
returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  existing text;
  total integer;
  v_email text;
  v_verified boolean;
  has_bootstrap boolean;
  is_listed boolean;
begin
  if p_user_id is null or not exists (select 1 from "user" where id = p_user_id) then
    raise exception 'PARKPASS: User not found';
  end if;
  perform pg_advisory_xact_lock(7400123);
  select role into existing from user_roles where user_id = p_user_id;
  if existing is not null then
    return existing;
  end if;
  select count(*) into total from user_roles;
  select lower(btrim(email)), coalesce("emailVerified", false)
    into v_email, v_verified
    from "user" where id = p_user_id;
  select exists (select 1 from admin_bootstrap) into has_bootstrap;
  is_listed := has_bootstrap
    and v_verified
    and exists (select 1 from admin_bootstrap where email = v_email);
  perform set_config('app.role_write', '1', true);
  if is_listed or (not has_bootstrap and total = 0) then
    insert into user_roles (user_id, role) values (p_user_id, 'admin');
    return 'admin';
  end if;
  insert into user_roles (user_id, role) values (p_user_id, 'applicant');
  return 'applicant';
end;
$fn$;

create or replace function purge_old_application_data()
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
  perform set_config('app.storage_write', '1', true);
  for rec in
    select
      id,
      licence_path,
      insurance_path,
      road_tax_path,
      ic_path,
      receipt_path,
      letter_path
    from applications
    where purged_at is null
      and (
        (status = 'rejected' and updated_at < now() - interval '30 days')
        or (
          status in ('pending', 'accepted', 'ended')
          and end_date is not null
          and end_date < today - 30
        )
      )
  loop
    delete from storage_objects
    where path is not null
      and path in (
        rec.licence_path,
        rec.insurance_path,
        rec.road_tax_path,
        rec.ic_path,
        rec.receipt_path,
        rec.letter_path
      );
    update applications
      set full_name = null,
          phone = null,
          address = null,
          vehicle_plate = null,
          vehicle_model = null,
          vehicle_color = null,
          licence_path = null,
          insurance_path = null,
          road_tax_path = null,
          ic_path = null,
          receipt_path = null,
          letter_path = null,
          purged_at = now()
    where id = rec.id;
    perform log_application_event(rec.id, null, 'purged', 'Personal details removed after 30 days');
    n := n + 1;
  end loop;
  -- Documents uploaded by a submit that never completed (or was abandoned) are
  -- not referenced by any application, so the loop above never sees them.
  delete from storage_objects o
  where o.created_at < now() - interval '24 hours'
    and o.path ~ '^[^/]+/(licence|insurance|road_tax|ic|receipt)/'
    and not exists (
      select 1 from applications a
      where o.path in (
        a.licence_path, a.insurance_path, a.road_tax_path,
        a.ic_path, a.receipt_path, a.letter_path
      )
    );
  return n;
end;
$fn$;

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
