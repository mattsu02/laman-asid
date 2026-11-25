-- ParkPass schema.
-- Roles live only in user_roles and are read through has_role / is_staff.
-- Applicants cannot UPDATE applications; receipt submission goes through
-- submit_payment_receipt. Direct writes to applications, storage_objects, and
-- user_roles are rejected by triggers unless a security-definer function sets
-- a transaction-local guard (app.admin_update / app.receipt_update /
-- app.storage_write / app.role_write).
--
-- Row level security policies encode the same read/write rules for any
-- non-owner role. The app connects as the table owner, and Postgres owners
-- bypass RLS unless it is FORCEd. FORCE is intentionally off: Neon's pooled
-- connections do not keep session GUCs across statements, so a forced policy
-- would hide every row. Server functions still scope every query by the
-- verified session user and call these functions.

create table if not exists zones (
  id text primary key,
  dorm_name text not null,
  building_number integer not null check (building_number >= 1),
  name text not null,
  created_at timestamptz not null default now(),
  unique (dorm_name, building_number)
);

create table if not exists slots (
  id text primary key,
  zone_id text not null references zones (id) on delete cascade,
  code text not null,
  status text not null default 'available' check (status in ('available', 'occupied', 'closed')),
  unique (zone_id, code)
);

create index if not exists slots_zone_idx on slots (zone_id);

create table if not exists user_roles (
  user_id text primary key references "user" (id) on delete cascade,
  role text not null check (role in ('admin', 'viewer', 'applicant')),
  updated_at timestamptz not null default now()
);

-- Personal columns are nullable on purpose. The insert trigger rejects bad
-- new rows; later columns can be added nullable so older applications remain valid.
create table if not exists applications (
  id text primary key,
  user_id text not null references "user" (id) on delete cascade,
  slot_id text not null references slots (id) on delete restrict,
  full_name text,
  phone text,
  address text,
  vehicle_plate text,
  vehicle_model text,
  vehicle_color text,
  start_date date,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  payment_amount numeric(12, 2),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending_verification', 'paid')),
  receipt_path text,
  letter_path text,
  licence_path text,
  insurance_path text,
  road_tax_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_user_idx on applications (user_id);
create index if not exists applications_slot_idx on applications (slot_id);

create unique index if not exists applications_one_active_slot
  on applications (slot_id)
  where status in ('pending', 'accepted');

create table if not exists storage_objects (
  path text primary key,
  owner_id text not null,
  mime text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  content bytea not null,
  created_at timestamptz not null default now()
);

create or replace function has_role(p_user_id text, p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from user_roles
    where user_id = p_user_id and role = p_role
  );
$fn$;

create or replace function is_staff(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from user_roles
    where user_id = p_user_id and role in ('admin', 'viewer')
  );
$fn$;

create or replace function storage_can_read(p_user_id text, p_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $fn$
begin
  if p_user_id is null or btrim(p_user_id) = '' or p_path is null or btrim(p_path) = '' then
    return false;
  end if;
  if p_path like 'qr/%' then
    return true;
  end if;
  if p_path like 'letters/%' then
    return public.is_staff(p_user_id) or p_path like 'letters/' || p_user_id || '/%';
  end if;
  if split_part(p_path, '/', 1) = p_user_id then
    return true;
  end if;
  if public.is_staff(p_user_id) then
    return position('/' in p_path) > 0;
  end if;
  return false;
end;
$fn$;

create or replace function guard_user_roles()
returns trigger
language plpgsql
as $fn$
begin
  if current_setting('app.role_write', true) = '1' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  raise exception 'PARKPASS: user_roles is protected';
end;
$fn$;

drop trigger if exists user_roles_guard on user_roles;
create trigger user_roles_guard
  before insert or update or delete on user_roles
  for each row execute function guard_user_roles();

create or replace function ensure_user_role(p_user_id text)
returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  existing text;
  total integer;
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
  perform set_config('app.role_write', '1', true);
  if total = 0 then
    insert into user_roles (user_id, role) values (p_user_id, 'admin');
    return 'admin';
  end if;
  insert into user_roles (user_id, role) values (p_user_id, 'applicant');
  return 'applicant';
end;
$fn$;

create or replace function set_user_role(p_actor text, p_target text, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  admins integer;
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_role not in ('admin', 'viewer', 'applicant') then
    raise exception 'PARKPASS: Unknown role';
  end if;
  if not exists (select 1 from "user" where id = p_target) then
    raise exception 'PARKPASS: User not found';
  end if;
  select count(*)::integer into admins from user_roles where role = 'admin';
  if p_role <> 'admin'
     and exists (select 1 from user_roles where user_id = p_target and role = 'admin')
     and admins <= 1 then
    raise exception 'PARKPASS: The college needs at least one admin';
  end if;
  perform set_config('app.role_write', '1', true);
  insert into user_roles (user_id, role)
  values (p_target, p_role)
  on conflict (user_id) do update
    set role = excluded.role, updated_at = now();
end;
$fn$;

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
  if new.start_date is null then
    raise exception 'PARKPASS: Enter a real calendar date';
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
  if new.licence_path = new.insurance_path
     or new.licence_path = new.road_tax_path
     or new.insurance_path = new.road_tax_path then
    raise exception 'PARKPASS: Upload each document separately';
  end if;
  if not exists (
    select 1 from storage_objects
    where path = new.licence_path and owner_id = new.user_id
  ) or not exists (
    select 1 from storage_objects
    where path = new.insurance_path and owner_id = new.user_id
  ) or not exists (
    select 1 from storage_objects
    where path = new.road_tax_path and owner_id = new.user_id
  ) then
    raise exception 'PARKPASS: A required document is missing';
  end if;
  if not exists (
    select 1 from slots
    where id = new.slot_id and status = 'available'
  ) or exists (
    select 1 from applications
    where slot_id = new.slot_id and status in ('pending', 'accepted')
  ) then
    raise exception 'PARKPASS: Slot not available';
  end if;

  new.full_name := btrim(new.full_name);
  new.phone := btrim(new.phone);
  new.address := btrim(new.address);
  new.vehicle_plate := upper(btrim(new.vehicle_plate));
  new.vehicle_model := btrim(new.vehicle_model);
  new.vehicle_color := btrim(new.vehicle_color);
  new.status := 'pending';
  new.payment_status := 'unpaid';
  new.payment_amount := null;
  new.receipt_path := null;
  new.letter_path := null;
  new.updated_at := now();
  return new;
end;
$fn$;

drop trigger if exists applications_validate_insert on applications;
create trigger applications_validate_insert
  before insert on applications
  for each row execute function validate_application_insert();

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
      or new.licence_path is distinct from old.licence_path
      or new.insurance_path is distinct from old.insurance_path
      or new.road_tax_path is distinct from old.road_tax_path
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

drop trigger if exists applications_block_write on applications;
create trigger applications_block_write
  before update or delete on applications
  for each row execute function applications_block_direct_write();

create or replace function submit_payment_receipt(
  p_user_id text,
  p_application_id text,
  p_receipt_path text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  app applications%rowtype;
begin
  select * into app from applications where id = p_application_id;
  if not found then
    raise exception 'PARKPASS: Application not found';
  end if;
  if app.user_id is distinct from p_user_id then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if app.status <> 'accepted' then
    raise exception 'PARKPASS: Payment is only available after acceptance';
  end if;
  if app.payment_status = 'paid' then
    raise exception 'PARKPASS: Payment already confirmed';
  end if;
  if p_receipt_path is null or p_receipt_path not like p_user_id || '/receipt/%' then
    raise exception 'PARKPASS: Invalid receipt path';
  end if;
  if not exists (
    select 1 from storage_objects
    where path = p_receipt_path and owner_id = p_user_id
  ) then
    raise exception 'PARKPASS: Receipt file is missing';
  end if;
  perform set_config('app.receipt_update', '1', true);
  update applications
    set receipt_path = p_receipt_path,
        payment_status = 'pending_verification'
    where id = p_application_id;
end;
$fn$;

create or replace function admin_update_application(
  p_actor text,
  p_id text,
  p_action text,
  p_amount text,
  p_letter_path text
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
          payment_status = 'unpaid',
          payment_amount = amt
      where id = p_id;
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

create or replace function guard_storage()
returns trigger
language plpgsql
as $fn$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.storage_write', true) = '1' then
      return old;
    end if;
    raise exception 'PARKPASS: Direct storage writes are not allowed';
  end if;
  if current_setting('app.storage_write', true) is distinct from '1' then
    raise exception 'PARKPASS: Direct storage writes are not allowed';
  end if;
  if octet_length(new.content) > 10485760 then
    raise exception 'PARKPASS: File exceeds 10MB';
  end if;
  return new;
end;
$fn$;

drop trigger if exists storage_guard on storage_objects;
create trigger storage_guard
  before insert or update or delete on storage_objects
  for each row execute function guard_storage();

create or replace function storage_put(
  p_actor text,
  p_path text,
  p_owner text,
  p_mime text,
  p_b64 text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  bytes bytea;
  sz integer;
begin
  if p_actor is null or btrim(p_actor) = '' then
    raise exception 'PARKPASS: Unauthorized';
  end if;
  begin
    bytes := decode(p_b64, 'base64');
  exception when others then
    raise exception 'PARKPASS: Could not read that file';
  end;
  sz := octet_length(bytes);
  if sz <= 0 or sz > 10485760 then
    raise exception 'PARKPASS: Each file must be 10MB or smaller';
  end if;

  if p_path like 'qr/%' then
    if not public.has_role(p_actor, 'admin') then
      raise exception 'PARKPASS: Forbidden';
    end if;
    if p_path <> 'qr/payment' then
      raise exception 'PARKPASS: Invalid QR path';
    end if;
    if p_mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception 'PARKPASS: QR code must be an image';
    end if;
    p_owner := p_actor;
  elsif p_path like 'letters/%' then
    if not public.has_role(p_actor, 'admin') then
      raise exception 'PARKPASS: Forbidden';
    end if;
    if p_mime <> 'application/pdf' then
      raise exception 'PARKPASS: Approval letter must be a PDF';
    end if;
    if p_owner is null or p_path not like 'letters/' || p_owner || '/%' then
      raise exception 'PARKPASS: Invalid letter path';
    end if;
  else
    if p_owner is distinct from p_actor or p_path not like p_actor || '/%' then
      raise exception 'PARKPASS: Forbidden';
    end if;
    if p_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
      raise exception 'PARKPASS: Upload a PDF or an image';
    end if;
  end if;

  perform set_config('app.storage_write', '1', true);
  insert into storage_objects (path, owner_id, mime, size_bytes, content)
  values (p_path, p_owner, p_mime, sz, bytes)
  on conflict (path) do update
    set owner_id = excluded.owner_id,
        mime = excluded.mime,
        size_bytes = excluded.size_bytes,
        content = excluded.content,
        created_at = now();
end;
$fn$;

create or replace function save_zone(
  p_actor text,
  p_id text,
  p_dorm text,
  p_building integer,
  p_name text,
  p_count integer
) returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  new_id text;
  i integer;
  existing_id text;
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_dorm is null or length(btrim(p_dorm)) < 1 or length(btrim(p_dorm)) > 40 then
    raise exception 'PARKPASS: Dorm name is required';
  end if;
  if p_name is null or length(btrim(p_name)) < 1 or length(btrim(p_name)) > 60 then
    raise exception 'PARKPASS: Building name is required';
  end if;
  if p_building is null or p_building < 1 or p_building > 30 then
    raise exception 'PARKPASS: Building number must be between 1 and 30';
  end if;
  if p_count is null or p_count < 1 or p_count > 40 then
    raise exception 'PARKPASS: A building needs between 1 and 40 slots';
  end if;

  begin
    if p_id is null or btrim(p_id) = '' then
      new_id := 'zone-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
      insert into zones (id, dorm_name, building_number, name)
      values (new_id, btrim(p_dorm), p_building, btrim(p_name));
    else
      new_id := p_id;
      update zones
        set dorm_name = btrim(p_dorm),
            building_number = p_building,
            name = btrim(p_name)
        where id = new_id;
      if not found then
        raise exception 'PARKPASS: Building not found';
      end if;
    end if;
  exception
    when unique_violation then
      raise exception 'PARKPASS: That dorm already has this building number';
  end;

  for i in 1..p_count loop
    select id into existing_id from slots where zone_id = new_id and code = i::text;
    if existing_id is null then
      insert into slots (id, zone_id, code, status)
      values (new_id || '-' || i::text, new_id, i::text, 'available')
      on conflict (id) do nothing;
    end if;
  end loop;

  delete from slots s
  where s.zone_id = new_id
    and s.code ~ '^[0-9]+$'
    and s.code::int > p_count
    and not exists (select 1 from applications a where a.slot_id = s.id);

  return new_id;
end;
$fn$;

create or replace function delete_zone(p_actor text, p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  delete from zones where id = p_id;
  if not found then
    raise exception 'PARKPASS: Building not found';
  end if;
exception
  when foreign_key_violation then
    raise exception 'PARKPASS: This building still has permit applications';
end;
$fn$;

create or replace function set_slot_status(p_actor text, p_slot_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_status not in ('available', 'occupied', 'closed') then
    raise exception 'PARKPASS: Unknown slot status';
  end if;
  update slots set status = p_status where id = p_slot_id;
  if not found then
    raise exception 'PARKPASS: Slot not found';
  end if;
end;
$fn$;

create or replace function delete_slot(p_actor text, p_slot_id text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  delete from slots where id = p_slot_id;
  if not found then
    raise exception 'PARKPASS: Slot not found';
  end if;
exception
  when foreign_key_violation then
    raise exception 'PARKPASS: That slot is linked to an application and was kept';
end;
$fn$;

create or replace function public_parking_board()
returns table (
  zone_id text,
  dorm_name text,
  building_number integer,
  zone_name text,
  slot_id text,
  slot_code text,
  display_status text
)
language sql
stable
security definer
set search_path = public
as $fn$
  select
    z.id,
    z.dorm_name,
    z.building_number,
    z.name,
    s.id,
    s.code,
    case
      when s.status = 'closed' then 'closed'
      when s.status = 'occupied' then 'taken'
      when exists (
        select 1 from applications a
        where a.slot_id = s.id and a.status in ('pending', 'accepted')
      ) then 'taken'
      else 'available'
    end
  from zones z
  join slots s on s.zone_id = z.id
  order by
    case z.dorm_name when 'Dahlia' then 0 when 'Tualang' then 1 else 2 end,
    z.building_number,
    case when s.code ~ '^[0-9]+$' then s.code::integer else 9999 end,
    s.code;
$fn$;

-- RLS. Owners bypass these; non-owner roles do not.
alter table zones enable row level security;
alter table slots enable row level security;
alter table applications enable row level security;
alter table user_roles enable row level security;
alter table storage_objects enable row level security;

drop policy if exists zones_public_read on zones;
create policy zones_public_read on zones for select using (true);

drop policy if exists slots_public_read on slots;
create policy slots_public_read on slots for select using (true);

drop policy if exists zones_admin_write on zones;
create policy zones_admin_write on zones for all
  using (public.has_role(current_setting('app.user_id', true), 'admin'))
  with check (public.has_role(current_setting('app.user_id', true), 'admin'));

drop policy if exists slots_admin_write on slots;
create policy slots_admin_write on slots for all
  using (public.has_role(current_setting('app.user_id', true), 'admin'))
  with check (public.has_role(current_setting('app.user_id', true), 'admin'));

drop policy if exists applications_select on applications;
create policy applications_select on applications for select
  using (
    user_id = current_setting('app.user_id', true)
    or public.is_staff(current_setting('app.user_id', true))
  );

drop policy if exists applications_insert_own on applications;
create policy applications_insert_own on applications for insert
  with check (user_id = current_setting('app.user_id', true));

drop policy if exists applications_update_admin on applications;
create policy applications_update_admin on applications for update
  using (public.has_role(current_setting('app.user_id', true), 'admin'))
  with check (public.has_role(current_setting('app.user_id', true), 'admin'));

drop policy if exists user_roles_read on user_roles;
create policy user_roles_read on user_roles for select
  using (
    user_id = current_setting('app.user_id', true)
    or public.has_role(current_setting('app.user_id', true), 'admin')
  );

drop policy if exists storage_read on storage_objects;
create policy storage_read on storage_objects for select
  using (public.storage_can_read(current_setting('app.user_id', true), path));

revoke all on table applications from public;
revoke all on table user_roles from public;
revoke all on table storage_objects from public;
grant select on zones, slots to public;

-- Applicants have no UPDATE privilege. Receipts go through the function.
revoke update on table applications from public;

insert into zones (id, dorm_name, building_number, name) values
  ('dahlia-1', 'Dahlia', 1, 'Dahlia 1'),
  ('dahlia-2', 'Dahlia', 2, 'Dahlia 2'),
  ('dahlia-3', 'Dahlia', 3, 'Dahlia 3'),
  ('tualang-1', 'Tualang', 1, 'Tualang 1'),
  ('tualang-2', 'Tualang', 2, 'Tualang 2'),
  ('tualang-3', 'Tualang', 3, 'Tualang 3')
on conflict (id) do nothing;

insert into slots (id, zone_id, code, status) values
  ('dahlia-1-pl-18d', 'dahlia-1', 'PL 18D', 'available'),
  ('dahlia-2-pl-3d', 'dahlia-2', 'PL 3D', 'available'),
  ('dahlia-2-pl-5d', 'dahlia-2', 'PL 5D', 'available'),
  ('dahlia-2-pl-12d', 'dahlia-2', 'PL 12D', 'available'),
  ('dahlia-2-pl-14d', 'dahlia-2', 'PL 14D', 'available'),
  ('dahlia-3-pl-9d', 'dahlia-3', 'PL 9D', 'available'),
  ('tualang-1-pl-2t', 'tualang-1', 'PL 2T', 'available'),
  ('tualang-2-pl-4t', 'tualang-2', 'PL 4T', 'available'),
  ('tualang-2-pl-10t', 'tualang-2', 'PL 10T', 'available'),
  ('tualang-3-pl-11t', 'tualang-3', 'PL 11T', 'available'),
  ('tualang-3-pl-14t', 'tualang-3', 'PL 14T', 'available')
on conflict (id) do nothing;
