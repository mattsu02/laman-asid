-- Red count badges on the tabs: "something here needs you".
--
-- 1. niaga_applications.applicant_seen_at: when the applicant last opened
--    their Ruang Niaga applications. A decision made after that is unread.
--    Rows already decided, and rows inserted already decided (the importer
--    from the old system), count as seen: those people already know.
-- 2. niaga_mark_seen(actor): the applicant opened My applications.
-- 3. nav_badges(actor): all four counts in one query, each only for the
--    roles that person holds, so nobody learns another module's workload.

alter table niaga_applications add column if not exists applicant_seen_at timestamptz;

do $$
begin
  perform set_config('app.niaga_write', '1', true);
  update niaga_applications
    set applicant_seen_at = coalesce(decided_at, now())
    where status <> 'pending' and applicant_seen_at is null;
  perform set_config('app.niaga_write', '0', true);
end $$;

create or replace function niaga_seen_on_insert()
returns trigger
language plpgsql
as $fn$
begin
  if new.status <> 'pending' and new.applicant_seen_at is null then
    new.applicant_seen_at := coalesce(new.decided_at, now());
  end if;
  return new;
end;
$fn$;

drop trigger if exists niaga_seen_on_insert on niaga_applications;
create trigger niaga_seen_on_insert
  before insert on niaga_applications
  for each row execute function niaga_seen_on_insert();

create or replace function niaga_mark_seen(p_actor text)
returns integer
language plpgsql
security definer
set search_path = public
as $fn$
declare
  n integer;
begin
  if p_actor is null or btrim(p_actor) = '' then
    return 0;
  end if;
  perform set_config('app.niaga_write', '1', true);
  update niaga_applications
    set applicant_seen_at = now()
    where user_id = p_actor
      and status <> 'pending'
      and decided_at is not null
      and (applicant_seen_at is null or applicant_seen_at < decided_at);
  get diagnostics n = row_count;
  perform set_config('app.niaga_write', '0', true);
  return n;
end;
$fn$;

create or replace function nav_badges(p_actor text)
returns table (park_staff integer, park_mine integer, niaga_staff integer, niaga_mine integer)
language sql
stable
security definer
set search_path = public
as $fn$
  select
    case when public.has_role(p_actor, 'admin') then (
      select count(*)::integer from applications
      where purged_at is null
        and (status = 'pending'
             or (status = 'accepted' and payment_status = 'pending_verification'))
    ) else 0 end,
    (
      select count(*)::integer from applications
      where user_id = p_actor
        and purged_at is null
        and status = 'accepted'
        and payment_status = 'unpaid'
        and receipt_path is null
    ),
    case when public.niaga_is_admin(p_actor) then (
      select count(*)::integer from niaga_applications where status = 'pending'
    ) else 0 end,
    (
      select count(*)::integer from niaga_applications
      where user_id = p_actor
        and status <> 'pending'
        and decided_at is not null
        and (applicant_seen_at is null or applicant_seen_at < decided_at)
    );
$fn$;
