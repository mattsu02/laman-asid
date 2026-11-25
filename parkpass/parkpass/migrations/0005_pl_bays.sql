-- Replace the numbered demo bays with the real PL stalls.

select set_config('app.admin_update', '1', true);

update applications
set slot_id = null
where slot_id in (
  select id from slots
  where zone_id in ('dahlia-1', 'dahlia-2', 'dahlia-3', 'tualang-1', 'tualang-2', 'tualang-3')
);

delete from slots
where zone_id in ('dahlia-1', 'dahlia-2', 'dahlia-3', 'tualang-1', 'tualang-2', 'tualang-3');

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
on conflict (id) do update set code = excluded.code, zone_id = excluded.zone_id, status = 'available';
