-- One private image per parking bay. Staff can view. Only an admin can replace or delete it.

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

create or replace function delete_bay_photo(p_actor text, p_slot_id text)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  if p_slot_id is null or p_slot_id !~ '^[A-Za-z0-9_-]{1,80}$' then
    raise exception 'PARKPASS: Bay not found';
  end if;
  if not exists (select 1 from slots where id = p_slot_id) then
    raise exception 'PARKPASS: Bay not found';
  end if;
  perform set_config('app.storage_write', '1', true);
  delete from storage_objects where path = 'bays/' || p_slot_id;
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
  perform set_config('app.storage_write', '1', true);
  delete from storage_objects where path = 'bays/' || p_slot_id;
  delete from slots where id = p_slot_id;
  if not found then
    raise exception 'PARKPASS: Slot not found';
  end if;
exception
  when foreign_key_violation then
    raise exception 'PARKPASS: That slot is linked to an application and was kept';
end;
$fn$;
