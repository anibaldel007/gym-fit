-- =============================================================================
-- Fit IA — RPC de sesiones de clase
-- Toda escritura de class_sessions pasa por estas funciones SECURITY DEFINER.
-- El cliente (authenticated) solo conserva SELECT sobre la tabla.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Una clase nunca borra sus sesiones ni el historial de reservas por cascada.
-- -----------------------------------------------------------------------------
alter table public.class_sessions
  drop constraint if exists class_sessions_class_id_fkey;

alter table public.class_sessions
  add constraint class_sessions_class_id_fkey
  foreign key (class_id) references public.classes (id) on delete restrict;

-- -----------------------------------------------------------------------------
-- Crear o editar una sesión programada.
-- Solo admin. Bloquea la fila para que la capacidad no baje por debajo de las
-- reservas ocupadas si alguien reserva al mismo tiempo.
-- -----------------------------------------------------------------------------
create or replace function public.save_class_session(
  p_id uuid,
  p_class_id uuid,
  p_session_date date,
  p_start_time time,
  p_capacity integer
)
returns table (outcome text, session_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_opening time;
  v_closing time;
  v_duration integer;
  v_now timestamp;
  v_status text;
  v_booked integer;
  v_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_capacity is null or p_capacity < 1 then
    return query select 'invalid_capacity'::text, null::uuid;
    return;
  end if;

  select c.duration_minutes
    into v_duration
  from public.classes c
  where c.id = p_class_id
    and c.is_active;

  if not found then
    return query select 'class_not_found_or_inactive'::text, null::uuid;
    return;
  end if;

  if p_id is not null then
    select s.status
      into v_status
    from public.class_sessions s
    where s.id = p_id
    for update;

    if not found then
      return query select 'session_not_found'::text, null::uuid;
      return;
    end if;

    if v_status <> 'scheduled' then
      return query select 'session_not_editable'::text, null::uuid;
      return;
    end if;
  end if;

  select g.timezone, g.opening_time, g.closing_time
    into v_timezone, v_opening, v_closing
  from public.gym_config g
  limit 1;

  v_timezone := coalesce(v_timezone, 'America/La_Paz');
  v_now := now() at time zone v_timezone;

  if (p_session_date + p_start_time) < v_now then
    return query select 'session_in_past'::text, null::uuid;
    return;
  end if;

  if v_opening is not null and v_closing is not null and v_closing > v_opening then
    if p_start_time < v_opening
      or (p_start_time + make_interval(mins => v_duration)) > v_closing
    then
      return query select 'outside_opening_hours'::text, null::uuid;
      return;
    end if;
  end if;

  if p_id is not null then
    select count(*)
      into v_booked
    from public.bookings b
    where b.class_session_id = p_id
      and b.status <> 'cancelled';

    if p_capacity < v_booked then
      return query select 'capacity_below_bookings'::text, null::uuid;
      return;
    end if;
  end if;

  begin
    if p_id is null then
      insert into public.class_sessions (class_id, session_date, start_time, capacity)
      values (p_class_id, p_session_date, p_start_time, p_capacity)
      returning id into v_id;
    else
      update public.class_sessions
      set class_id = p_class_id,
          session_date = p_session_date,
          start_time = p_start_time,
          capacity = p_capacity
      where id = p_id
      returning id into v_id;
    end if;
  exception
    when unique_violation then
      return query select 'slot_taken'::text, null::uuid;
      return;
  end;

  return query select 'saved'::text, v_id;
end;
$$;

comment on function public.save_class_session(uuid, uuid, date, time, integer) is
  'Crea o edita una sesión programada (solo admin). Valida horario del gimnasio, fechas y capacidad.';

-- -----------------------------------------------------------------------------
-- Cancelar o completar una sesión. Cancelar arrastra sus reservas vivas.
-- Solo admin.
-- -----------------------------------------------------------------------------
create or replace function public.set_class_session_status(
  p_id uuid,
  p_status text
)
returns table (outcome text, cancelled_bookings integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_status text;
  v_session_date date;
  v_today date;
  v_cancelled integer := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_status is null or p_status not in ('cancelled', 'completed') then
    return query select 'invalid_status'::text, 0;
    return;
  end if;

  select g.timezone
    into v_timezone
  from public.gym_config g
  limit 1;

  v_timezone := coalesce(v_timezone, 'America/La_Paz');
  v_today := (now() at time zone v_timezone)::date;

  select s.status, s.session_date
    into v_status, v_session_date
  from public.class_sessions s
  where s.id = p_id
  for update;

  if not found then
    return query select 'not_found'::text, 0;
    return;
  end if;

  if v_status = p_status then
    return query select 'already_in_status'::text, 0;
    return;
  end if;

  -- cancelled y completed son terminales.
  if v_status <> 'scheduled' then
    return query select 'invalid_status'::text, 0;
    return;
  end if;

  if p_status = 'completed' and v_session_date > v_today then
    return query select 'session_in_future'::text, 0;
    return;
  end if;

  update public.class_sessions
  set status = p_status
  where id = p_id;

  if p_status = 'cancelled' then
    update public.bookings
    set status = 'cancelled'
    where class_session_id = p_id
      and status in ('confirmed', 'attended');

    get diagnostics v_cancelled = row_count;
  end if;

  return query select 'updated'::text, v_cancelled;
end;
$$;

comment on function public.set_class_session_status(uuid, text) is
  'Cancela o completa una sesión (solo admin). Cancelar marca en cascada las reservas vivas.';

-- -----------------------------------------------------------------------------
-- Escrituras de class_sessions solo por RPC.
-- -----------------------------------------------------------------------------
revoke insert, update, delete on public.class_sessions from authenticated;

revoke all on function public.save_class_session(uuid, uuid, date, time, integer) from public;
revoke all on function public.set_class_session_status(uuid, text) from public;

grant execute on function public.save_class_session(uuid, uuid, date, time, integer) to authenticated;
grant execute on function public.set_class_session_status(uuid, text) to authenticated;
