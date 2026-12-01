alter table applications
  add column if not exists purged_at timestamptz;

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
          status in ('accepted', 'ended')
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
  perform purge_old_application_data();
  return n;
end;
$fn$;
