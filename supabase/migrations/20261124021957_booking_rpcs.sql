-- =============================================================================
-- Fit IA — RPC de reservas
-- Toda escritura de bookings pasa por estas funciones SECURITY DEFINER.
-- El cliente (authenticated) solo conserva SELECT sobre la tabla.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Reservar una plaza. Bloquea la sesión con FOR UPDATE para que dos
-- recepcionistas simultáneos no puedan exceder el cupo.
-- -----------------------------------------------------------------------------
create or replace function public.book_class_session(
  p_member_id uuid,
  p_class_session_id uuid
)
returns table (outcome text, booking_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_now timestamp;
  v_today date;
  v_session_status text;
  v_session_date date;
  v_start_time time;
  v_capacity integer;
  v_class_active boolean;
  v_member_status text;
  v_booking_id uuid;
  v_booking_status text;
  v_booked integer;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  select g.timezone
    into v_timezone
  from public.gym_config g
  limit 1;

  v_timezone := coalesce(v_timezone, 'America/La_Paz');
  v_now := now() at time zone v_timezone;
  v_today := v_now::date;

  select s.status, s.session_date, s.start_time, s.capacity, c.is_active
    into v_session_status, v_session_date, v_start_time, v_capacity, v_class_active
  from public.class_sessions s
  join public.classes c on c.id = s.class_id
  where s.id = p_class_session_id
  for update of s;

  if not found then
    return query select 'session_not_found'::text, null::uuid;
    return;
  end if;

  if v_session_status <> 'scheduled'
    or not coalesce(v_class_active, false)
    or (v_session_date + v_start_time) < v_now
  then
    return query select 'session_not_bookable'::text, null::uuid;
    return;
  end if;

  select m.status
    into v_member_status
  from public.members m
  where m.id = p_member_id;

  if not found then
    return query select 'member_not_found'::text, null::uuid;
    return;
  end if;

  if v_member_status <> 'active' then
    return query select 'member_inactive'::text, null::uuid;
    return;
  end if;

  if not exists (
    select 1
    from public.member_memberships mm
    join public.memberships p on p.id = mm.membership_id
    where mm.member_id = p_member_id
      and mm.status = 'active'
      and p.is_active
      and mm.start_date <= v_today
      and mm.end_date >= v_today
  ) then
    return query select 'membership_invalid'::text, null::uuid;
    return;
  end if;

  select b.id, b.status
    into v_booking_id, v_booking_status
  from public.bookings b
  where b.member_id = p_member_id
    and b.class_session_id = p_class_session_id
  for update;

  if found and v_booking_status <> 'cancelled' then
    return query select 'already_booked'::text, v_booking_id;
    return;
  end if;

  select count(*)
    into v_booked
  from public.bookings b
  where b.class_session_id = p_class_session_id
    and b.status <> 'cancelled';

  if v_booked >= v_capacity then
    return query select 'capacity_full'::text, null::uuid;
    return;
  end if;

  -- Una reserva cancelada se reactiva: conserva su rastro y respeta el UNIQUE.
  if v_booking_id is not null then
    update public.bookings
    set status = 'confirmed',
        created_at = now()
    where id = v_booking_id;

    return query select 'booked'::text, v_booking_id;
    return;
  end if;

  begin
    insert into public.bookings (member_id, class_session_id)
    values (p_member_id, p_class_session_id)
    returning id into v_booking_id;
  exception
    when unique_violation then
      return query select 'already_booked'::text, null::uuid;
      return;
  end;

  return query select 'booked'::text, v_booking_id;
end;
$$;

comment on function public.book_class_session(uuid, uuid) is
  'Reserva una plaza validando membresía vigente y cupo con bloqueo de fila.';

-- -----------------------------------------------------------------------------
-- Cancelar una reserva confirmada. Una reserva con asistencia debe revertirse
-- primero con set_booking_attendance.
-- -----------------------------------------------------------------------------
create or replace function public.cancel_booking(p_booking_id uuid)
returns table (outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  select b.status
    into v_status
  from public.bookings b
  where b.id = p_booking_id
  for update;

  if not found then
    return query select 'not_found'::text;
    return;
  end if;

  if v_status = 'cancelled' then
    return query select 'already_cancelled'::text;
    return;
  end if;

  if v_status <> 'confirmed' then
    return query select 'not_cancellable'::text;
    return;
  end if;

  update public.bookings
  set status = 'cancelled'
  where id = p_booking_id;

  return query select 'cancelled'::text;
end;
$$;

comment on function public.cancel_booking(uuid) is
  'Cancela una reserva confirmada y libera el cupo de la sesión.';

-- -----------------------------------------------------------------------------
-- Marcar o desmarcar asistencia.
-- Marcar: solo sesiones de hoy o pasadas.
-- Revertir: solo el mismo día de la sesión.
-- -----------------------------------------------------------------------------
create or replace function public.set_booking_attendance(
  p_booking_id uuid,
  p_attended boolean
)
returns table (outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_today date;
  v_status text;
  v_session_status text;
  v_session_date date;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_attended is null then
    return query select 'not_confirmed'::text;
    return;
  end if;

  select g.timezone
    into v_timezone
  from public.gym_config g
  limit 1;

  v_timezone := coalesce(v_timezone, 'America/La_Paz');
  v_today := (now() at time zone v_timezone)::date;

  select b.status, s.status, s.session_date
    into v_status, v_session_status, v_session_date
  from public.bookings b
  join public.class_sessions s on s.id = b.class_session_id
  where b.id = p_booking_id
  for update of b;

  if not found then
    return query select 'not_found'::text;
    return;
  end if;

  if p_attended then
    if v_status <> 'confirmed'
      or v_session_status not in ('scheduled', 'completed')
    then
      return query select 'not_confirmed'::text;
      return;
    end if;

    if v_session_date > v_today then
      return query select 'session_in_future'::text;
      return;
    end if;

    update public.bookings
    set status = 'attended'
    where id = p_booking_id;
  else
    if v_status <> 'attended' then
      return query select 'not_confirmed'::text;
      return;
    end if;

    if v_session_date <> v_today then
      return query select 'revert_window_closed'::text;
      return;
    end if;

    update public.bookings
    set status = 'confirmed'
    where id = p_booking_id;
  end if;

  return query select 'updated'::text;
end;
$$;

comment on function public.set_booking_attendance(uuid, boolean) is
  'Marca asistencia en sesiones de hoy o pasadas y permite revertirla solo el mismo día.';

-- -----------------------------------------------------------------------------
-- Escrituras de bookings solo por RPC.
-- -----------------------------------------------------------------------------
revoke insert, update, delete on public.bookings from authenticated;

revoke all on function public.book_class_session(uuid, uuid) from public;
revoke all on function public.cancel_booking(uuid) from public;
revoke all on function public.set_booking_attendance(uuid, boolean) from public;

grant execute on function public.book_class_session(uuid, uuid) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;
grant execute on function public.set_booking_attendance(uuid, boolean) to authenticated;
