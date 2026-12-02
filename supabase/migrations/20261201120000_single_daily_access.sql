-- =============================================================================
-- Fit IA — Un solo ingreso permitido por miembro y día (spec 04)
--
-- 1) Amplía el catálogo cerrado de motivos con `already_checked_in`.
-- 2) Índice parcial para localizar el primer `allowed` del día de un miembro.
-- 3) Recrea `verify_access` con `first_checked_at`: bloquea la fila del miembro
--    con `for update`, evalúa la membresía primero y, solo si la membresía es
--    válida, rechaza el segundo ingreso del día sin insertar fila.
--
-- Excepción aprobada en la spec 04: el intento duplicado NO se registra en
-- `access_logs`; se aparta de AGENTS.md §13 y de la SPEC 03.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Catálogo de motivos
-- -----------------------------------------------------------------------------
alter table public.access_logs
  drop constraint if exists access_logs_reason_check;

alter table public.access_logs
  add constraint access_logs_reason_check check (
    reason in (
      'allowed', 'invalid_ci', 'ci_not_found', 'member_inactive',
      'membership_disabled', 'membership_pending',
      'membership_not_started', 'membership_expired', 'no_membership',
      'already_checked_in'
    )
  );

comment on column public.access_logs.reason is
  'Código del motivo de la decisión. `already_checked_in` existe en el catálogo pero hoy no se almacena: es un motivo de respuesta de verify_access.';

-- `already_checked_in` se añade al catálogo cerrado aunque no se inserte.
-- `access_logs_reason_consistent` se conserva: `denied` + `already_checked_in`
-- es coherente.

-- -----------------------------------------------------------------------------
-- Primer ingreso permitido del miembro dentro del día del gimnasio.
-- -----------------------------------------------------------------------------
create index if not exists access_logs_member_allowed_checked_at_idx
  on public.access_logs (member_id, checked_at desc)
  where decision = 'allowed';

-- -----------------------------------------------------------------------------
-- Verificación de acceso con la regla de un ingreso diario.
-- Precedencia:
--   invalid_ci -> ci_not_found -> member_inactive -> membership_disabled ->
--   membership_pending -> membership_not_started -> membership_expired ->
--   no_membership -> already_checked_in -> allowed
-- La membresía siempre gana sobre el duplicado.
-- -----------------------------------------------------------------------------
drop function if exists public.verify_access(text, text);

create function public.verify_access(p_ci text, p_method text)
returns table (
  decision text,
  reason text,
  log_id uuid,
  checked_at timestamptz,
  first_checked_at timestamptz,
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
  v_ci_masked text;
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
  v_first_checked_at timestamptz;
  v_day_start timestamptz;
  v_day_end timestamptz;
begin
  if not (select public.is_staff()) then
    raise exception 'insufficient_privilege' using errcode = '42501';
  end if;

  if p_method is null or p_method not in ('voice', 'manual') then
    raise exception 'invalid_parameter_value' using errcode = '22023';
  end if;

  v_ci := regexp_replace(coalesce(p_ci, ''), '\D', '', 'g');
  v_ci_masked := case
    when length(v_ci) > 3 then repeat('•', length(v_ci) - 3) || right(v_ci, 3)
    else repeat('•', length(v_ci))
  end;
  v_today := public.gym_today();

  if length(v_ci) < 3 or length(v_ci) > 20 then
    v_reason := 'invalid_ci';
  else
    -- El índice funcional no es único; el orden fija un ganador determinista.
    -- `for update` serializa las verificaciones simultáneas del mismo miembro.
    select m.id, m.name, m.status, m.profile_image
      into v_member_id, v_member_name, v_member_status, v_member_photo
    from public.members m
    where regexp_replace(m.ci, '\D', '', 'g') = v_ci
    order by m.created_at, m.id
    limit 1
    for update;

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

  -- Un solo ingreso permitido por miembro dentro del día del gimnasio.
  -- Solo se evalúa cuando la membresía ya autorizó el acceso.
  if v_decision = 'allowed' then
    select b.start_at, b.end_at
      into v_day_start, v_day_end
    from public.gym_day_bounds(v_today) as b;

    select al.checked_at
      into v_first_checked_at
    from public.access_logs al
    where al.member_id = v_member_id
      and al.decision = 'allowed'
      and al.checked_at >= v_day_start
      and al.checked_at < v_day_end
    order by al.checked_at, al.id
    limit 1;

    if found then
      -- Excepción aprobada en la spec 04: el duplicado no se registra.
      v_decision := 'denied';
      v_reason := 'already_checked_in';
      v_checked_at := now();

      return query
      select
        v_decision,
        v_reason,
        null::uuid,
        v_checked_at,
        v_first_checked_at,
        v_member_name,
        v_ci_masked,
        v_member_photo,
        v_plan_name,
        v_mm_end;
      return;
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
    v_first_checked_at,
    v_member_name,
    v_ci_masked,
    v_member_photo,
    v_plan_name,
    v_mm_end;
end;
$$;

comment on function public.verify_access(text, text) is
  'Verifica el ingreso por CI, registra el intento sin guardar el CI completo y permite un solo ingreso diario por miembro.';

-- -----------------------------------------------------------------------------
-- Grants: `drop function` los elimina; se restauran en esta misma migración.
-- -----------------------------------------------------------------------------
revoke all on function public.verify_access(text, text) from public, anon;

grant execute on function public.verify_access(text, text) to authenticated;
