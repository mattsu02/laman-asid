-- Admin can accept first, then assign or change the bay on an accepted permit.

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
  chosen text;
begin
  if not public.has_role(p_actor, 'admin') then
    raise exception 'PARKPASS: Forbidden';
  end if;
  select * into app from applications where id = p_id;
  if not found then
    raise exception 'PARKPASS: Application not found';
  end if;
  perform set_config('app.admin_update', '1', true);
  chosen := nullif(btrim(coalesce(p_slot_id, '')), '');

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
    if chosen is not null then
      if not exists (
        select 1 from slots where id = chosen and status = 'available'
      ) or exists (
        select 1 from applications
        where slot_id = chosen and status in ('pending', 'accepted') and id <> p_id
      ) then
        raise exception 'PARKPASS: Slot not available';
      end if;
    end if;
    update applications
      set status = 'accepted',
          slot_id = chosen,
          payment_status = 'unpaid',
          payment_amount = amt
      where id = p_id;
    if chosen is not null then
      update slots set status = 'occupied' where id = chosen;
    end if;
  elsif p_action = 'assign_slot' then
    if app.status <> 'accepted' then
      raise exception 'PARKPASS: Only accepted applications can be assigned a bay';
    end if;
    if chosen is null then
      raise exception 'PARKPASS: Choose a parking bay';
    end if;
    if chosen is distinct from app.slot_id then
      if not exists (
        select 1 from slots where id = chosen and status = 'available'
      ) or exists (
        select 1 from applications
        where slot_id = chosen and status in ('pending', 'accepted') and id <> p_id
      ) then
        raise exception 'PARKPASS: Slot not available';
      end if;
      update applications set slot_id = chosen where id = p_id;
      if app.slot_id is not null then
        update slots set status = 'available'
        where id = app.slot_id and status = 'occupied';
      end if;
      update slots set status = 'occupied' where id = chosen;
    end if;
  elsif p_action = 'reject' then
    if app.status <> 'pending' then
      raise exception 'PARKPASS: Only pending applications can be rejected';
    end if;
    update applications set status = 'rejected' where id = p_id;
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
    update applications set payment_amount = amt where id = p_id;
  elsif p_action = 'mark_paid' then
    if app.status <> 'accepted' then
      raise exception 'PARKPASS: Only accepted applications can be marked paid';
    end if;
    if app.payment_status <> 'pending_verification' or app.receipt_path is null then
      raise exception 'PARKPASS: A receipt must be uploaded before payment is confirmed';
    end if;
    update applications set payment_status = 'paid' where id = p_id;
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
    update applications set letter_path = p_letter_path where id = p_id;
  else
    raise exception 'PARKPASS: Unknown action';
  end if;
end;
$fn$;
