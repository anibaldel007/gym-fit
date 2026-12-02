-- =============================================================================
-- Fit IA — Control de acceso por dictado de CI (spec 03)
--
-- 1) Cierra el contrato de `access_logs`: motivo obligatorio, catálogo de
--    motivos y coherencia entre decisión y motivo.
-- 2) Índice funcional sobre los dígitos del CI e índice por método/fecha.
-- 3) Retira la escritura directa sobre `access_logs` a `authenticated`; el
--    único escritor es `verify_access`.
-- 4) `gym_day_bounds`: convierte un día del gimnasio en el rango de instantes
--    que usa el historial.
-- 5) `verify_access`: evalúa identidad, estado del miembro, suscripción y plan,
--    y registra el intento en la misma transacción. SECURITY DEFINER.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Contrato de access_logs
-- -----------------------------------------------------------------------------
alter table public.access_logs
  alter column reason set not null,
  add constraint access_logs_reason_check check (
    reason in (
      'allowed', 'invalid_ci', 'ci_not_found', 'member_inactive',
      'membership_disabled', 'membership_pending',
      'membership_not_started', 'membership_expired', 'no_membership'
    )
  ),
  add constraint access_logs_reason_consistent
    check ((decision = 'allowed') = (reason = 'allowed'));

comment on column public.access_logs.reason is
  'Código del motivo de la decisión; catálogo cerrado por access_logs_reason_check.';

create index access_logs_method_checked_at_idx
  on public.access_logs (method, checked_at desc);

-- El índice no es único: dos CIs que solo difieran en separadores serían
-- ambiguos. `verify_access` resuelve con un LIMIT 1 determinista.
create index members_ci_digits_idx
  on public.members (regexp_replace(ci, '\D', '', 'g'));

revoke insert, update, delete on public.access_logs from authenticated;

-- -----------------------------------------------------------------------------
-- Día del gimnasio -> rango de instantes [start_at, end_at).
-- SECURITY INVOKER: no necesita privilegios extra; usa la zona de gym_config.
-- -----------------------------------------------------------------------------
create or replace function public.gym_day_bounds(p_date date default null)
returns table (
  day date,
  start_at timestamptz,
  end_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with cfg as (
    select coalesce(
      (select g.timezone from public.gym_config g limit 1),
      'America/La_Paz'
    ) as tz
  ),
  bounds as (
    select
      coalesce(p_date, (now() at time zone cfg.tz)::date) as day,
      cfg.tz
    from cfg
  )
  select
    b.day,
    (b.day::timestamp at time zone b.tz) as start_at,
    ((b.day + 1)::timestamp at time zone b.tz) as end_at
  from bounds b;
$$;

comment on function public.gym_day_bounds(date) is
  'Convierte un día local del gimnasio en el rango [start_at, end_at) de instantes.';

-- -----------------------------------------------------------------------------
-- Verificación de acceso.
-- Precedencia identidad primero:
--   invalid_ci -> ci_not_found -> member_inactive -> membership_disabled ->
--   membership_pending -> membership_not_started -> membership_expired ->
--   no_membership
-- Solo lectura sobre membresías y pagos: no llama a expire_stale_memberships.
-- -----------------------------------------------------------------------------
create or replace function public.verify_access(p_ci text, p_method text)
returns table (
  decision text,
  reason text,
  log_id uuid,
  checked_at timestamptz,
  member_name text,
  member_ci_masked text,
  member_photo_url text,
  membership_name text,
  membership_end_date date
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ci text;
  v_today date;
  v_member_id uuid;
  v_member_name text;
  v_member_status text;
  v_member_photo text;
  v_decision text := 'denied';
  v_reason text;
  v_plan_name text;
  v_mm_end date;
  v_log_id uuid;
  v_checked_at timestamptz;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_method is null or p_method not in ('voice', 'manual') then
    raise exception 'invalid_parameter_value' using errcode = '22023';
  end if;

  v_ci := regexp_replace(coalesce(p_ci, ''), '\D', '', 'g');
  v_today := public.gym_today();

  if length(v_ci) < 3 or length(v_ci) > 20 then
    v_reason := 'invalid_ci';
  else
    -- El índice funcional no es único; el orden fija un ganador determinista.
    select m.id, m.name, m.status, m.profile_image
      into v_member_id, v_member_name, v_member_status, v_member_photo
    from public.members m
    where regexp_replace(m.ci, '\D', '', 'g') = v_ci
    order by m.created_at, m.id
    limit 1;

    if not found then
      v_reason := 'ci_not_found';
    elsif v_member_status <> 'active' then
      v_reason := 'member_inactive';
    else
      -- Plan desactivado que cubre hoy: gana sobre cualquier otra categoría.
      select p.name, mm.end_date
        into v_plan_name, v_mm_end
      from public.member_memberships mm
      join public.memberships p on p.id = mm.membership_id
      where mm.member_id = v_member_id
        and mm.status = 'active'
        and mm.end_date >= v_today
        and p.is_active = false
      order by mm.end_date desc, mm.created_at desc, mm.id
      limit 1;

      if found then
        v_reason := 'membership_disabled';
      else
        -- Suscripción pendiente que aún no habilita el ingreso.
        select p.name, mm.end_date
          into v_plan_name, v_mm_end
        from public.member_memberships mm
        join public.memberships p on p.id = mm.membership_id
        where mm.member_id = v_member_id
          and mm.status = 'pending'
          and mm.end_date >= v_today
        order by mm.end_date desc, mm.created_at desc, mm.id
        limit 1;

        if found then
          v_reason := 'membership_pending';
        else
          -- Suscripción vigente: plan activo y hoy dentro del período.
          select p.name, mm.end_date
            into v_plan_name, v_mm_end
          from public.member_memberships mm
          join public.memberships p on p.id = mm.membership_id
          where mm.member_id = v_member_id
            and mm.status = 'active'
            and p.is_active = true
            and mm.start_date <= v_today
            and mm.end_date >= v_today
          order by mm.end_date desc, mm.created_at desc, mm.id
          limit 1;

          if found then
            v_decision := 'allowed';
            v_reason := 'allowed';
          else
            -- Suscripción activa que todavía no empieza.
            select p.name, mm.end_date
              into v_plan_name, v_mm_end
            from public.member_memberships mm
            join public.memberships p on p.id = mm.membership_id
            where mm.member_id = v_member_id
              and mm.status = 'active'
              and p.is_active = true
              and mm.start_date > v_today
            order by mm.end_date desc, mm.created_at desc, mm.id
            limit 1;

            if found then
              v_reason := 'membership_not_started';
            else
              -- Suscripción vencida (activa sin normalizar o ya expirada).
              select p.name, mm.end_date
                into v_plan_name, v_mm_end
              from public.member_memberships mm
              join public.memberships p on p.id = mm.membership_id
              where mm.member_id = v_member_id
                and mm.status in ('active', 'expired')
                and mm.end_date < v_today
              order by mm.end_date desc, mm.created_at desc, mm.id
              limit 1;

              if found then
                v_reason := 'membership_expired';
              else
                v_reason := 'no_membership';
              end if;
            end if;
          end if;
        end if;
      end if;
    end if;
  end if;

  insert into public.access_logs (
    member_id,
    decision,
    reason,
    method,
    user_id,
    checked_at
  )
  values (
    v_member_id,
    v_decision,
    v_reason,
    p_method,
    (select auth.uid()),
    now()
  )
  returning public.access_logs.id, public.access_logs.checked_at
  into v_log_id, v_checked_at;

  return query
  select
    v_decision,
    v_reason,
    v_log_id,
    v_checked_at,
    v_member_name,
    case
      when length(v_ci) > 3
        then repeat('•', length(v_ci) - 3) || right(v_ci, 3)
      else repeat('•', length(v_ci))
    end,
    v_member_photo,
    v_plan_name,
    v_mm_end;
end;
$$;

comment on function public.verify_access(text, text) is
  'Verifica el ingreso de un miembro por CI y registra el intento sin guardar el CI completo.';

-- -----------------------------------------------------------------------------
-- Grants: solo staff autenticado puede verificar y consultar los límites del día.
-- -----------------------------------------------------------------------------
revoke all on function public.gym_day_bounds(date) from public, anon;
revoke all on function public.verify_access(text, text) from public, anon;

grant execute on function public.gym_day_bounds(date) to authenticated;
grant execute on function public.verify_access(text, text) to authenticated;
