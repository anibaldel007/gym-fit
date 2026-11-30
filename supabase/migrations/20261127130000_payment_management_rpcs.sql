-- =============================================================================
-- Fit IA — Pagos manuales: gestión de registros existentes
--
-- 1) `update_pending_payment`: corrige un cobro pendiente (monto, concepto,
--    fecha, método y notas). Un pago `paid` es inmutable.
-- 2) `set_paid_payment_notes`: único cambio permitido sobre un pago pagado,
--    exclusivo del administrador.
-- 3) `delete_pending_payment`: elimina un pendiente y su suscripción `pending`,
--    exclusivo del administrador.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Editar un pago pendiente. El plan y el miembro no cambian: para eso se borra
-- el pendiente y se registra de nuevo.
-- -----------------------------------------------------------------------------
create or replace function public.update_pending_payment(
  p_payment_id uuid,
  p_amount numeric,
  p_concept text,
  p_payment_date date,
  p_method text,
  p_notes text
)
returns table (outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_concept text;
  v_today date;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  select p.status
    into v_status
  from public.payments p
  where p.id = p_payment_id
  for update;

  if not found then
    return query select 'not_found'::text;
    return;
  end if;

  if v_status <> 'pending' then
    return query select 'not_pending'::text;
    return;
  end if;

  if p_amount is null or p_amount < 0 or p_amount > 9999999999.99 then
    return query select 'invalid_amount'::text;
    return;
  end if;

  v_concept := btrim(coalesce(p_concept, ''));

  if char_length(v_concept) < 1 or char_length(v_concept) > 120 then
    return query select 'invalid_concept'::text;
    return;
  end if;

  v_today := public.gym_today();

  if p_payment_date is null then
    return query select 'invalid_payment_date'::text;
    return;
  end if;

  if p_payment_date > v_today then
    return query select 'payment_date_in_future'::text;
    return;
  end if;

  if p_method is null or p_method not in ('cash', 'transfer', 'pos') then
    return query select 'invalid_method'::text;
    return;
  end if;

  update public.payments
     set amount = p_amount,
         concept = v_concept,
         payment_date = p_payment_date,
         method = p_method,
         notes = nullif(btrim(coalesce(p_notes, '')), '')
   where id = p_payment_id;

  return query select 'updated'::text;
end;
$$;

comment on function public.update_pending_payment(
  uuid, numeric, text, date, text, text
) is
  'Edita un pago pendiente sin tocar su miembro, plan ni suscripción.';

-- -----------------------------------------------------------------------------
-- Notas de un pago pagado: el único campo editable después de confirmar y solo
-- para el administrador.
-- -----------------------------------------------------------------------------
create or replace function public.set_paid_payment_notes(
  p_payment_id uuid,
  p_notes text
)
returns table (outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_notes text;
begin
  if not (select public.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  select p.status
    into v_status
  from public.payments p
  where p.id = p_payment_id
  for update;

  if not found then
    return query select 'not_found'::text;
    return;
  end if;

  if v_status <> 'paid' then
    return query select 'not_paid'::text;
    return;
  end if;

  v_notes := nullif(btrim(coalesce(p_notes, '')), '');

  if v_notes is not null and char_length(v_notes) > 500 then
    return query select 'invalid_notes'::text;
    return;
  end if;

  update public.payments
     set notes = v_notes
   where id = p_payment_id;

  return query select 'updated'::text;
end;
$$;

comment on function public.set_paid_payment_notes(uuid, text) is
  'Actualiza las notas de un pago pagado; solo administrador.';

-- -----------------------------------------------------------------------------
-- Eliminar un pago pendiente junto con su suscripción pendiente.
-- -----------------------------------------------------------------------------
create or replace function public.delete_pending_payment(p_payment_id uuid)
returns table (outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_mm_id uuid;
  v_mm_status text;
begin
  if not (select public.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  select p.status, p.member_membership_id
    into v_status, v_mm_id
  from public.payments p
  where p.id = p_payment_id
  for update;

  if not found then
    return query select 'not_found'::text;
    return;
  end if;

  if v_status <> 'pending' then
    return query select 'not_pending'::text;
    return;
  end if;

  if v_mm_id is not null then
    select mm.status
      into v_mm_status
    from public.member_memberships mm
    where mm.id = v_mm_id
    for update;

    if found and v_mm_status <> 'pending' then
      return query select 'membership_not_pending'::text;
      return;
    end if;
  end if;

  delete from public.payments where id = p_payment_id;

  if v_mm_id is not null then
    delete from public.member_memberships where id = v_mm_id;
  end if;

  return query select 'deleted'::text;
end;
$$;

comment on function public.delete_pending_payment(uuid) is
  'Elimina un pago pendiente y su suscripción pendiente; solo administrador.';

-- -----------------------------------------------------------------------------
-- Grants: anon nunca ejecuta; las restricciones de rol viven en cada función.
-- -----------------------------------------------------------------------------
revoke all on function public.update_pending_payment(
  uuid, numeric, text, date, text, text
) from public, anon;
revoke all on function public.set_paid_payment_notes(uuid, text)
  from public, anon;
revoke all on function public.delete_pending_payment(uuid) from public, anon;

grant execute on function public.update_pending_payment(
  uuid, numeric, text, date, text, text
) to authenticated;
grant execute on function public.set_paid_payment_notes(uuid, text)
  to authenticated;
grant execute on function public.delete_pending_payment(uuid)
  to authenticated;
