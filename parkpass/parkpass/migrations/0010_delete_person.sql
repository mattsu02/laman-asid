-- Admin-only removal of a user, their applications, and their uploaded files.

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

  delete from storage_objects where owner_id = p_target;
  update application_events set actor_id = null where actor_id = p_target;

  perform set_config('app.role_write', '1', true);
  delete from "user" where id = p_target;
end;
$fn$;
