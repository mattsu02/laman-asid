-- Ruang Niaga: short-term trading lots at UiTM Kampus Dengkil, merged in from
-- the old single-file Sistem Ruang Niaga (Firebase).
--
-- Same rules as the ParkPass tables:
--   * Roles for this module live in niaga_staff and are separate from the
--     ParkPass user_roles. Someone can be a Niaga admin and a parking applicant.
--   * Staff are added by email in niaga_staff_invites. The invite becomes a
--     niaga_staff row the first time that verified email signs in.
--   * Applicants can only insert their own application. Every later change
--     goes through a security-definer function that checks the actor, which
--     sets a transaction-local guard (app.niaga_write) the triggers accept.
--   * Files live in storage_objects under niaga/<user id>/... Only the owner
--     and Niaga staff can read them; ParkPass staff cannot.
-- Messages raised with the PARKPASS: prefix are shown to the person as is.

create table if not exists niaga_staff (
  user_id text primary key references "user" (id) on delete cascade,
  role text not null check (role in ('admin', 'viewer')),
  updated_at timestamptz not null default now()
);

create table if not exists niaga_staff_invites (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  role text not null check (role in ('admin', 'viewer')),
  created_at timestamptz not null default now()
);

-- The two admin accounts the old system had in its code.
insert into niaga_staff_invites (email, role) values
  ('hep.asasi.uitm@uitm.edu.my', 'admin'),
  ('2024411422@student.uitm.edu.my', 'admin')
on conflict (email) do nothing;

create table if not exists niaga_business_types (
  name text primary key check (char_length(btrim(name)) between 2 and 80),
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

insert into niaga_business_types (name, sort_order) values
  ('Makanan & Minuman', 10),
  ('Jualan Sim Kad & Promosi Telco', 20),
  ('Pakaian, Tekstil & Aksesori', 30),
  ('Gajet, Elektronik & Baik Pulih', 40),
  ('Kesihatan, Kecantikan & Kosmetik', 50),
  ('Buku, Alat Tulis & Percetakan', 60),
  ('Perkhidmatan & Konsultasi', 70),
  ('Serbaneka', 80),
  ('Parcel', 90),
  ('Lain-lain Peruncitan', 1000)
on conflict (name) do nothing;

create table if not exists niaga_lots (
  id text primary key,
  floor smallint not null check (floor in (1, 2)),
  number text not null,
  status text not null default 'empty' check (status in ('empty', 'reserved', 'occupied')),
  application_id text,
  reserve_label text,
  reserve_until date,
  reserve_note text,
  claim_label text,
  claim_note text,
  updated_at timestamptz not null default now(),
  unique (floor, number)
);

-- Tingkat 1: lots 01-10. Tingkat 2: lots 15-30.
insert into niaga_lots (id, floor, number)
select 'L1-' || lpad(n::text, 2, '0'), 1, lpad(n::text, 2, '0') from generate_series(1, 10) as n
on conflict (id) do nothing;
insert into niaga_lots (id, floor, number)
select 'L2-' || lpad(n::text, 2, '0'), 2, lpad(n::text, 2, '0') from generate_series(15, 30) as n
on conflict (id) do nothing;

create sequence if not exists niaga_ref_seq start with 1001;
create sequence if not exists niaga_letter_seq start with 1;

create table if not exists niaga_applications (
  id text primary key,
  ref_no text not null unique,
  -- Null only for rows brought over from the old system before that person
  -- signed in here. claim_email links them on their first sign-in.
  user_id text references "user" (id) on delete cascade,
  claim_email text,
  applicant_name text not null,
  ic_number text not null,
  business_name text not null,
  business_reg_no text not null,
  business_type text not null,
  operating_hours text not null,
  phone_personal text not null,
  phone_office text,
  email text not null,
  business_address text not null,
  preferred_floor smallint check (preferred_floor in (1, 2)),
  start_date date not null,
  end_date date not null,
  workers jsonb not null default '[]'::jsonb,
  vehicles jsonb not null default '[]'::jsonb,
  sales_items jsonb not null default '[]'::jsonb,
  receipt_path text,
  document_paths jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  lot_id text references niaga_lots (id) on delete set null,
  daily_rate numeric(10, 2) not null default 15.00 check (daily_rate >= 0 and daily_rate <= 10000),
  lot_count integer not null default 1 check (lot_count between 1 and 10),
  admin_remarks text,
  letter_ref_no text,
  letter_date_masihi text,
  letter_date_hijri text,
  venue_text text,
  decided_at timestamptz,
  decided_by text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  check (jsonb_typeof(workers) = 'array'),
  check (jsonb_typeof(vehicles) = 'array'),
  check (jsonb_typeof(sales_items) = 'array'),
  check (jsonb_typeof(document_paths) = 'array')
);

create index if not exists niaga_applications_user_idx on niaga_applications (user_id);
create index if not exists niaga_applications_status_idx on niaga_applications (status, submitted_at desc);
create index if not exists niaga_applications_claim_idx on niaga_applications (lower(claim_email)) where user_id is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'niaga_lots_application_fk'
  ) then
    alter table niaga_lots
      add constraint niaga_lots_application_fk
      foreign key (application_id) references niaga_applications (id) on delete set null;
  end if;
end $$;

create table if not exists niaga_events (
  id bigserial primary key,
  application_id text references niaga_applications (id) on delete cascade,
  lot_id text,
  actor_id text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists niaga_events_app_idx on niaga_events (application_id, created_at);

create table if not exists niaga_letters (
  id bigserial primary key,
  application_id text not null references niaga_applications (id) on delete cascade,
  doc_mode text not null check (doc_mode in ('surat', 'pekerja', 'jualan', 'pakej')),
  ref_no text not null,
  snapshot jsonb not null default '{}'::jsonb,
  saved_by text,
  saved_at timestamptz not null default now()
);
create index if not exists niaga_letters_app_idx on niaga_letters (application_id, saved_at desc);

-- ---------------------------------------------------------------------------
-- Roles

create or replace function niaga_role_of(p_user_id text)
returns text
language sql
stable
security definer
set search_path = public
as $fn$
  select role from niaga_staff where user_id = p_user_id;
$fn$;

create or replace function niaga_is_staff(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (select 1 from niaga_staff where user_id = p_user_id);
$fn$;

create or replace function niaga_is_admin(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (select 1 from niaga_staff where user_id = p_user_id and role = 'admin');
$fn$;

-- Called on every sign-in. Turns a matching invite into a staff role and links
-- applications imported from the old system to this account. Both only for a
-- verified email. Returns 'admin', 'viewer' or 'none'.
create or replace function niaga_bootstrap(p_user_id text)
returns text
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_email text;
  v_verified boolean;
  v_role text;
  v_invite text;
begin
  if p_user_id is null or btrim(p_user_id) = '' then
    raise exception 'PARKPASS: Unauthorized';
  end if;
  select lower(btrim(email)), coalesce("emailVerified", false)
    into v_email, v_verified
    from "user" where id = p_user_id;
  if v_email is null then
    raise exception 'PARKPASS: User not found';
  end if;

  select role into v_role from niaga_staff where user_id = p_user_id;
  if v_verified then
    if v_role is null then
      select role into v_invite from niaga_staff_invites where email = v_email;
      if v_invite is not null then
        insert into niaga_staff (user_id, role) values (p_user_id, v_invite)
        on conflict (user_id) do nothing;
        v_role := v_invite;
      end if;
    end if;
    perform set_config('app.niaga_write', '1', true);
    update niaga_applications
      set user_id = p_user_id, updated_at = now()
      where user_id is null and lower(btrim(claim_email)) = v_email;
  end if;
  return coalesce(v_role, 'none');
end;
$fn$;

create or replace function niaga_set_staff(p_actor text, p_email text, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_target text;
  v_admins integer;
begin
  if not public.niaga_is_admin(p_actor) then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'PARKPASS: Enter a valid email address';
  end if;
  if p_role not in ('admin', 'viewer', 'none') then
    raise exception 'PARKPASS: Unknown role';
  end if;
  select id into v_target from "user" where lower(btrim(email)) = v_email;

  if p_role = 'none' then
    if v_target = p_actor then
      raise exception 'PARKPASS: You cannot remove your own access';
    end if;
    if v_target is not null and exists (select 1 from niaga_staff where user_id = v_target and role = 'admin') then
      select count(*)::integer into v_admins from niaga_staff where role = 'admin';
      if v_admins <= 1 then
        raise exception 'PARKPASS: The last Niaga admin cannot be removed';
      end if;
    end if;
    delete from niaga_staff_invites where email = v_email;
    if v_target is not null then
      delete from niaga_staff where user_id = v_target;
    end if;
    return;
  end if;

  if v_target = p_actor and p_role <> 'admin' then
    raise exception 'PARKPASS: You cannot remove your own admin access';
  end if;
  insert into niaga_staff_invites (email, role) values (v_email, p_role)
  on conflict (email) do update set role = excluded.role;
  if v_target is not null and exists (select 1 from "user" where id = v_target and "emailVerified") then
    insert into niaga_staff (user_id, role) values (v_target, p_role)
    on conflict (user_id) do update set role = excluded.role, updated_at = now();
  end if;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Guards: no direct writes to applications and lots outside these functions.

create or replace function niaga_guard_write()
returns trigger
language plpgsql
as $fn$
begin
  if current_setting('app.niaga_write', true) = '1' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  if tg_table_name = 'niaga_applications' and tg_op = 'INSERT' then
    return new;
  end if;
  -- Cascade from deleting the person (delete_person): the user row is gone.
  if tg_table_name = 'niaga_applications' and tg_op = 'DELETE' then
    if old.user_id is not null and not exists (select 1 from "user" where id = old.user_id) then
      return old;
    end if;
  end if;
  raise exception 'PARKPASS: Ruang Niaga records can only be changed through the app';
end;
$fn$;

drop trigger if exists niaga_applications_guard on niaga_applications;
create trigger niaga_applications_guard
  before insert or update or delete on niaga_applications
  for each row execute function niaga_guard_write();

drop trigger if exists niaga_lots_guard on niaga_lots;
create trigger niaga_lots_guard
  before update or delete on niaga_lots
  for each row execute function niaga_guard_write();

-- A person removed by delete_person takes their applications with them; free
-- the lot each one held. Named zz_ so it fires after the guard (name order).
create or replace function niaga_free_lot_on_delete()
returns trigger
language plpgsql
as $fn$
begin
  perform set_config('app.niaga_write', '1', true);
  update niaga_lots
    set status = 'empty', application_id = null, updated_at = now()
    where application_id = old.id;
  return old;
end;
$fn$;

drop trigger if exists niaga_applications_zz_free_lot on niaga_applications;
create trigger niaga_applications_zz_free_lot
  before delete on niaga_applications
  for each row execute function niaga_free_lot_on_delete();

create or replace function niaga_today()
returns date
language sql
stable
as $fn$
  select (timezone('Asia/Kuala_Lumpur', now()))::date;
$fn$;

-- Every file an applicant attaches must be theirs and already uploaded.
create or replace function niaga_owns_file(p_user_id text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select p_path is not null
    and p_path like 'niaga/' || p_user_id || '/%'
    and exists (select 1 from storage_objects where path = p_path and owner_id = p_user_id);
$fn$;

create or replace function niaga_validate_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  w jsonb;
  p jsonb;
  food boolean;
begin
  if current_setting('app.niaga_write', true) = '1' then
    -- Imports from the old system come through niaga_import_application.
    return new;
  end if;
  if new.user_id is null then
    raise exception 'PARKPASS: Unauthorized';
  end if;

  new.id := coalesce(nullif(btrim(new.id), ''), gen_random_uuid()::text);
  new.ref_no := 'ASID-' || extract(year from public.niaga_today())::int || '-' || nextval('niaga_ref_seq');
  new.claim_email := null;
  new.status := 'pending';
  new.lot_id := null;
  new.daily_rate := 15.00;
  new.lot_count := 1;
  new.admin_remarks := null;
  new.letter_ref_no := null;
  new.letter_date_masihi := null;
  new.letter_date_hijri := null;
  new.venue_text := null;
  new.decided_at := null;
  new.decided_by := null;
  new.submitted_at := now();
  new.updated_at := now();

  if not exists (select 1 from niaga_business_types where name = new.business_type) then
    raise exception 'PARKPASS: Choose a business type from the list';
  end if;
  if new.start_date < public.niaga_today() then
    raise exception 'PARKPASS: The start date cannot be in the past';
  end if;
  if new.end_date - new.start_date > 180 then
    raise exception 'PARKPASS: A booking can be at most 180 days';
  end if;
  if jsonb_array_length(new.workers) > 20 or jsonb_array_length(new.vehicles) > 10
     or jsonb_array_length(new.sales_items) > 60 or jsonb_array_length(new.document_paths) > 6 then
    raise exception 'PARKPASS: Too many rows in the form';
  end if;
  if jsonb_array_length(new.sales_items) = 0 then
    raise exception 'PARKPASS: Add at least one item you will sell';
  end if;

  if not public.niaga_owns_file(new.user_id, new.receipt_path) then
    raise exception 'PARKPASS: Upload your payment receipt';
  end if;
  for p in select * from jsonb_array_elements(new.document_paths) loop
    if jsonb_typeof(p) <> 'string' or not public.niaga_owns_file(new.user_id, p #>> '{}') then
      raise exception 'PARKPASS: A supporting document is missing. Upload it again';
    end if;
  end loop;

  food := new.business_type ilike 'Makanan%';
  for w in select * from jsonb_array_elements(new.workers) loop
    if coalesce(w ->> 'typhoidPath', '') <> '' then
      if not public.niaga_owns_file(new.user_id, w ->> 'typhoidPath') then
        raise exception 'PARKPASS: A typhoid certificate is missing. Upload it again';
      end if;
    elsif food then
      raise exception 'PARKPASS: Every worker handling food needs a typhoid certificate';
    end if;
  end loop;

  return new;
end;
$fn$;

drop trigger if exists niaga_applications_validate on niaga_applications;
create trigger niaga_applications_validate
  before insert on niaga_applications
  for each row execute function niaga_validate_insert();

create or replace function niaga_log(p_app text, p_lot text, p_actor text, p_action text, p_detail text)
returns void
language sql
security definer
set search_path = public
as $fn$
  insert into niaga_events (application_id, lot_id, actor_id, action, detail)
  values (p_app, p_lot, p_actor, p_action, nullif(btrim(coalesce(p_detail, '')), ''));
$fn$;

create or replace function niaga_log_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  perform public.niaga_log(new.id, null, new.user_id, 'submitted', null);
  return new;
end;
$fn$;

drop trigger if exists niaga_applications_log_insert on niaga_applications;
create trigger niaga_applications_log_insert
  after insert on niaga_applications
  for each row execute function niaga_log_insert();

-- ---------------------------------------------------------------------------
-- Staff actions

-- approve: needs a lot that is empty, reserved, or already this application's.
-- reject: needs remarks. reopen: back to pending. Both free the lot.
create or replace function niaga_decide(
  p_actor text,
  p_app text,
  p_action text,
  p_lot text,
  p_remarks text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_app niaga_applications%rowtype;
  v_lot niaga_lots%rowtype;
  v_remarks text := nullif(btrim(coalesce(p_remarks, '')), '');
begin
  if not public.niaga_is_admin(p_actor) then
    raise exception 'PARKPASS: Forbidden';
  end if;
  select * into v_app from niaga_applications where id = p_app for update;
  if v_app.id is null then
    raise exception 'PARKPASS: Application not found';
  end if;
  perform set_config('app.niaga_write', '1', true);

  if p_action = 'approve' then
    select * into v_lot from niaga_lots where id = p_lot for update;
    if v_lot.id is null then
      raise exception 'PARKPASS: Choose a lot';
    end if;
    if v_lot.status = 'occupied' and v_lot.application_id is distinct from v_app.id then
      raise exception 'PARKPASS: That lot is already taken';
    end if;
    if v_app.lot_id is not null and v_app.lot_id <> v_lot.id then
      update niaga_lots set status = 'empty', application_id = null, updated_at = now()
        where id = v_app.lot_id and application_id = v_app.id;
    end if;
    update niaga_lots
      set status = 'occupied', application_id = v_app.id,
          reserve_label = null, reserve_until = null, reserve_note = null,
          claim_label = null, claim_note = null, updated_at = now()
      where id = v_lot.id;
    update niaga_applications
      set status = 'approved',
          lot_id = v_lot.id,
          admin_remarks = coalesce(v_remarks, admin_remarks),
          letter_ref_no = coalesce(letter_ref_no, '100-UiTMSEL(JKTSRN.1/' || nextval('niaga_letter_seq') || ')'),
          venue_text = null,
          decided_at = now(),
          decided_by = p_actor,
          updated_at = now()
      where id = v_app.id;
    perform public.niaga_log(v_app.id, v_lot.id, p_actor, 'approved', 'Lot ' || v_lot.number || ', Tingkat ' || v_lot.floor);
  elsif p_action = 'reject' then
    if v_remarks is null then
      raise exception 'PARKPASS: Write a reason for the applicant';
    end if;
    update niaga_lots set status = 'empty', application_id = null, updated_at = now()
      where application_id = v_app.id;
    update niaga_applications
      set status = 'rejected', lot_id = null, admin_remarks = v_remarks,
          decided_at = now(), decided_by = p_actor, updated_at = now()
      where id = v_app.id;
    perform public.niaga_log(v_app.id, null, p_actor, 'rejected', v_remarks);
  elsif p_action = 'reopen' then
    update niaga_lots set status = 'empty', application_id = null, updated_at = now()
      where application_id = v_app.id;
    update niaga_applications
      set status = 'pending', lot_id = null, decided_at = null, decided_by = null, updated_at = now()
      where id = v_app.id;
    perform public.niaga_log(v_app.id, null, p_actor, 'reopened', null);
  else
    raise exception 'PARKPASS: Unknown action';
  end if;
end;
$fn$;

-- reserve: hold an empty lot for an event or group. claim: in use with no
-- tenant (e.g. JKTSRN's own counter). free: back to empty; a tenant keeps
-- their approval but loses the lot.
create or replace function niaga_set_lot(
  p_actor text,
  p_lot text,
  p_action text,
  p_label text,
  p_until date,
  p_note text
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_lot niaga_lots%rowtype;
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.niaga_is_admin(p_actor) then
    raise exception 'PARKPASS: Forbidden';
  end if;
  select * into v_lot from niaga_lots where id = p_lot for update;
  if v_lot.id is null then
    raise exception 'PARKPASS: Lot not found';
  end if;
  perform set_config('app.niaga_write', '1', true);

  if p_action in ('reserve', 'claim') then
    if v_lot.application_id is not null then
      raise exception 'PARKPASS: Free the lot from its tenant first';
    end if;
    if v_label is null or char_length(v_label) > 80 then
      raise exception 'PARKPASS: Give the lot a short label';
    end if;
    if p_action = 'reserve' then
      if p_until is not null and p_until < public.niaga_today() then
        raise exception 'PARKPASS: The hold date cannot be in the past';
      end if;
      update niaga_lots
        set status = 'reserved', reserve_label = v_label, reserve_until = p_until, reserve_note = v_note,
            claim_label = null, claim_note = null, updated_at = now()
        where id = v_lot.id;
    else
      update niaga_lots
        set status = 'occupied', claim_label = v_label, claim_note = v_note,
            reserve_label = null, reserve_until = null, reserve_note = null, updated_at = now()
        where id = v_lot.id;
    end if;
  elsif p_action = 'free' then
    if v_lot.application_id is not null then
      update niaga_applications set lot_id = null, updated_at = now()
        where id = v_lot.application_id;
    end if;
    update niaga_lots
      set status = 'empty', application_id = null,
          reserve_label = null, reserve_until = null, reserve_note = null,
          claim_label = null, claim_note = null, updated_at = now()
      where id = v_lot.id;
  else
    raise exception 'PARKPASS: Unknown action';
  end if;
  perform public.niaga_log(v_lot.application_id, v_lot.id, p_actor, 'lot_' || p_action, v_label);
end;
$fn$;

-- Letter details an admin edits before printing, plus an archive record.
create or replace function niaga_save_letter(
  p_actor text,
  p_app text,
  p_mode text,
  p_ref text,
  p_masihi text,
  p_hijri text,
  p_venue text,
  p_rate numeric,
  p_lots integer
) returns bigint
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_app niaga_applications%rowtype;
  v_id bigint;
begin
  if not public.niaga_is_admin(p_actor) then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_mode not in ('surat', 'pekerja', 'jualan', 'pakej') then
    raise exception 'PARKPASS: Unknown document';
  end if;
  select * into v_app from niaga_applications where id = p_app for update;
  if v_app.id is null then
    raise exception 'PARKPASS: Application not found';
  end if;
  if v_app.status <> 'approved' then
    raise exception 'PARKPASS: Approve the application before making its letter';
  end if;
  if char_length(btrim(coalesce(p_ref, ''))) not between 3 and 60 then
    raise exception 'PARKPASS: Enter the letter reference number';
  end if;
  if p_rate is null or p_rate < 0 or p_rate > 10000 then
    raise exception 'PARKPASS: Enter a daily rate';
  end if;
  if p_lots is null or p_lots < 1 or p_lots > 10 then
    raise exception 'PARKPASS: Number of lots must be between 1 and 10';
  end if;
  perform set_config('app.niaga_write', '1', true);
  update niaga_applications
    set letter_ref_no = btrim(p_ref),
        letter_date_masihi = nullif(btrim(coalesce(p_masihi, '')), ''),
        letter_date_hijri = nullif(btrim(coalesce(p_hijri, '')), ''),
        venue_text = nullif(btrim(coalesce(p_venue, '')), ''),
        daily_rate = p_rate,
        lot_count = p_lots,
        updated_at = now()
    where id = v_app.id;
  insert into niaga_letters (application_id, doc_mode, ref_no, snapshot, saved_by)
  values (
    v_app.id, p_mode, btrim(p_ref),
    jsonb_build_object('masihi', p_masihi, 'hijri', p_hijri, 'venue', p_venue, 'rate', p_rate, 'lots', p_lots),
    p_actor
  )
  returning id into v_id;
  perform public.niaga_log(v_app.id, null, p_actor, 'letter_saved', btrim(p_ref));
  return v_id;
end;
$fn$;

create or replace function niaga_set_business_type(p_actor text, p_name text, p_remove boolean)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_name text := btrim(coalesce(p_name, ''));
begin
  if not public.niaga_is_admin(p_actor) then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'PARKPASS: Business type must be 2 to 80 characters';
  end if;
  if p_remove then
    if v_name = 'Lain-lain Peruncitan' then
      raise exception 'PARKPASS: Keep the catch-all type';
    end if;
    delete from niaga_business_types where name = v_name;
  else
    insert into niaga_business_types (name, sort_order)
    values (v_name, (select coalesce(max(sort_order), 0) + 10 from niaga_business_types where sort_order < 1000))
    on conflict (name) do nothing;
  end if;
end;
$fn$;

-- Used only by scripts/import-niaga.mjs (as the database owner).
create or replace function niaga_import_begin()
returns void
language sql
as $fn$
  select set_config('app.niaga_write', '1', true);
$fn$;

-- ---------------------------------------------------------------------------
-- Files: niaga/<owner>/<kind>/<file>. Owner and Niaga staff only.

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
  if p_path like 'niaga/%' then
    return split_part(p_path, '/', 2) = p_user_id or public.niaga_is_staff(p_user_id);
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
  bay_id text;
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

  if p_path like 'niaga/%' then
    if p_path not like 'niaga/' || p_actor || '/%'
       or substr(p_path, char_length('niaga/' || p_actor || '/') + 1) !~ '^(receipt|document|typhoid)/[A-Za-z0-9._-]{1,140}$' then
      raise exception 'PARKPASS: Forbidden';
    end if;
    if p_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp') then
      raise exception 'PARKPASS: Upload a PDF or an image';
    end if;
    p_owner := p_actor;
  elsif p_path like 'qr/%' then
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
  elsif p_path like 'bays/%' then
    if not public.has_role(p_actor, 'admin') then
      raise exception 'PARKPASS: Forbidden';
    end if;
    if p_path !~ '^bays/[A-Za-z0-9_-]{1,80}$' then
      raise exception 'PARKPASS: Invalid bay photo';
    end if;
    if p_mime not in ('image/jpeg', 'image/png', 'image/webp') then
      raise exception 'PARKPASS: Bay photo must be an image';
    end if;
    bay_id := split_part(p_path, '/', 2);
    if not exists (select 1 from slots where id = bay_id) then
      raise exception 'PARKPASS: Bay not found';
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

-- Uploads from a Niaga form that was never sent are removed after a day, like
-- the parking ones.
create or replace function niaga_purge_orphan_files()
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  n integer;
begin
  perform set_config('app.storage_write', '1', true);
  delete from storage_objects o
  where o.path like 'niaga/%'
    and o.created_at < now() - interval '24 hours'
    and not exists (
      select 1 from niaga_applications a
      where a.receipt_path = o.path
        or a.document_paths ? o.path
        or exists (select 1 from jsonb_array_elements(a.workers) w where w ->> 'typhoidPath' = o.path)
    );
  get diagnostics n = row_count;
  return n;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Fix from 0010: delete_person removed the person's files without unlocking
-- the storage guard, so deleting anyone who had uploaded a file failed.

create or replace function delete_person(p_actor text, p_target text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  admins integer;
  target_role text;
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_actor is null or p_target is null or p_actor = p_target then
    raise exception 'PARKPASS: You cannot delete your own account';
  end if;
  if not exists (select 1 from "user" where id = p_target) then
    raise exception 'PARKPASS: User not found';
  end if;

  select role into target_role from user_roles where user_id = p_target;
  if target_role = 'admin' then
    select count(*)::integer into admins from user_roles where role = 'admin';
    if admins <= 1 then
      raise exception 'PARKPASS: The last admin cannot be deleted';
    end if;
  end if;

  update slots set status = 'available'
  where status = 'occupied'
    and id in (
      select slot_id from applications
      where user_id = p_target and status in ('pending', 'accepted')
    );

  perform set_config('app.storage_write', '1', true);
  delete from storage_objects where owner_id = p_target;
  update application_events set actor_id = null where actor_id = p_target;

  perform set_config('app.role_write', '1', true);
  delete from "user" where id = p_target;
end;
$fn$;

-- ---------------------------------------------------------------------------
-- Row level security, as for the ParkPass tables (the app connects as owner).

alter table niaga_staff enable row level security;
alter table niaga_staff_invites enable row level security;
alter table niaga_business_types enable row level security;
alter table niaga_lots enable row level security;
alter table niaga_applications enable row level security;
alter table niaga_events enable row level security;
alter table niaga_letters enable row level security;

drop policy if exists niaga_business_types_read on niaga_business_types;
create policy niaga_business_types_read on niaga_business_types for select using (true);

drop policy if exists niaga_lots_staff_read on niaga_lots;
create policy niaga_lots_staff_read on niaga_lots for select
  using (public.niaga_is_staff(current_setting('app.user_id', true)));

drop policy if exists niaga_applications_read on niaga_applications;
create policy niaga_applications_read on niaga_applications for select
  using (
    user_id = current_setting('app.user_id', true)
    or public.niaga_is_staff(current_setting('app.user_id', true))
  );

drop policy if exists niaga_applications_insert_own on niaga_applications;
create policy niaga_applications_insert_own on niaga_applications for insert
  with check (user_id = current_setting('app.user_id', true));

revoke all on table niaga_staff, niaga_staff_invites, niaga_lots, niaga_applications, niaga_events, niaga_letters from public;
grant select on table niaga_business_types to public;
