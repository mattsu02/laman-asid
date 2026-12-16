-- Laman ASiD portal admin: wanirfanyay@gmail.com is admin of both modules.
--
-- Parking: added to admin_bootstrap, so a new account with this verified email
-- becomes admin. Ruang Niaga: added as a staff invite, turned into a role on
-- sign-in. If the account already exists with a verified email, both roles are
-- granted now, so nothing waits for the next sign-in.

insert into admin_bootstrap (email) values ('wanirfanyay@gmail.com')
on conflict (email) do nothing;

insert into niaga_staff_invites (email, role) values ('wanirfanyay@gmail.com', 'admin')
on conflict (email) do update set role = 'admin';

do $$
declare
  v_user text;
begin
  select id into v_user
    from "user"
    where lower(btrim(email)) = 'wanirfanyay@gmail.com' and coalesce("emailVerified", false)
    limit 1;
  if v_user is null then
    return;
  end if;
  perform set_config('app.role_write', '1', true);
  insert into user_roles (user_id, role) values (v_user, 'admin')
  on conflict (user_id) do update set role = 'admin';
  perform set_config('app.role_write', '0', true);
  perform set_config('app.niaga_write', '1', true);
  insert into niaga_staff (user_id, role) values (v_user, 'admin')
  on conflict (user_id) do update set role = 'admin';
  perform set_config('app.niaga_write', '0', true);
end;
$$;
