-- =============================================================================
-- Fit IA — Esquema inicial
-- Tablas, índices, restricciones, helpers de rol, trigger de perfil y RLS.
-- Zona horaria por defecto del gimnasio: America/La_Paz.
-- =============================================================================

create extension if not exists pg_trgm with schema extensions;

-- -----------------------------------------------------------------------------
-- Usuarios del sistema (perfil vinculado a auth.users)
-- -----------------------------------------------------------------------------
create table public.gym_users (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) > 0),
  role text not null default 'receptionist'
    check (role in ('admin', 'receptionist')),
  created_at timestamptz not null default now()
);

comment on table public.gym_users is
  'Perfil de usuario del sistema (admin o recepcionista) vinculado a auth.users.';

-- -----------------------------------------------------------------------------
-- Configuración del gimnasio (fila única)
-- -----------------------------------------------------------------------------
create table public.gym_config (
  id uuid primary key default gen_random_uuid(),
  gym_name text not null check (length(btrim(gym_name)) > 0),
  address text,
  phone text,
  email text,
  timezone text not null default 'America/La_Paz',
  opening_time time,
  closing_time time,
  is_singleton boolean not null default true unique check (is_singleton),
  created_at timestamptz not null default now()
);

comment on table public.gym_config is
  'Configuración del gimnasio. Una sola fila garantizada por is_singleton.';

insert into public.gym_config (gym_name, timezone, opening_time, closing_time)
values ('Fit IA', 'America/La_Paz', '06:00', '22:00')
on conflict (is_singleton) do nothing;

-- -----------------------------------------------------------------------------
-- Miembros
-- -----------------------------------------------------------------------------
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  ci text not null unique check (length(btrim(ci)) between 3 and 20),
  phone text,
  email text,
  profile_image text,
  status text not null default 'active'
    check (status in ('active', 'inactive')),
  created_at timestamptz not null default now()
);

comment on column public.members.ci is
  'Cédula de identidad como texto para preservar ceros iniciales.';

-- -----------------------------------------------------------------------------
-- Planes de membresía
-- -----------------------------------------------------------------------------
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  price numeric(12, 2) not null check (price >= 0),
  duration_days integer not null check (duration_days > 0),
  benefits text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Historial de membresías de cada miembro
-- -----------------------------------------------------------------------------
create table public.member_memberships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  membership_id uuid not null references public.memberships (id) on delete restrict,
  start_date date not null,
  end_date date not null,
  price_at_purchase numeric(12, 2) not null check (price_at_purchase >= 0),
  status text not null default 'pending'
    check (status in ('active', 'pending', 'expired', 'cancelled')),
  registered_by uuid references public.gym_users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint member_memberships_dates_valid check (end_date >= start_date)
);

-- -----------------------------------------------------------------------------
-- Pagos manuales (efectivo, transferencia, POS físico)
-- -----------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  member_membership_id uuid references public.member_memberships (id) on delete set null,
  amount numeric(12, 2) not null check (amount >= 0),
  concept text not null check (length(btrim(concept)) > 0),
  payment_date date not null default current_date,
  method text not null check (method in ('cash', 'transfer', 'pos')),
  status text not null default 'pending'
    check (status in ('paid', 'pending')),
  notes text,
  registered_by uuid references public.gym_users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Clases y sesiones
-- -----------------------------------------------------------------------------
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) > 0),
  instructor text not null check (length(btrim(instructor)) > 0),
  duration_minutes integer not null check (duration_minutes > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  session_date date not null,
  start_time time not null,
  capacity integer not null check (capacity > 0),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'cancelled', 'completed')),
  created_at timestamptz not null default now(),
  constraint class_sessions_unique_slot unique (class_id, session_date, start_time)
);

-- -----------------------------------------------------------------------------
-- Reservas
-- -----------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  class_session_id uuid not null references public.class_sessions (id) on delete cascade,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'cancelled', 'attended')),
  created_at timestamptz not null default now(),
  constraint bookings_unique_member_session unique (member_id, class_session_id)
);

-- -----------------------------------------------------------------------------
-- Registro de intentos de acceso (sin CI completo)
-- -----------------------------------------------------------------------------
create table public.access_logs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members (id) on delete set null,
  decision text not null check (decision in ('allowed', 'denied')),
  reason text,
  method text not null check (method in ('voice', 'manual')),
  user_id uuid references public.gym_users (id) on delete set null,
  checked_at timestamptz not null default now()
);

comment on table public.access_logs is
  'Intentos de ingreso. Nunca almacena el número completo de cédula.';

-- -----------------------------------------------------------------------------
-- Índices para búsquedas y reportes frecuentes
-- -----------------------------------------------------------------------------
create index members_status_idx on public.members (status);
create index members_name_trgm_idx on public.members using gin (name extensions.gin_trgm_ops);
create index members_phone_idx on public.members (phone);

create index member_memberships_member_idx
  on public.member_memberships (member_id, end_date desc);
create index member_memberships_status_end_idx
  on public.member_memberships (status, end_date);
create index member_memberships_membership_idx
  on public.member_memberships (membership_id);

create index payments_payment_date_idx on public.payments (payment_date desc);
create index payments_member_idx on public.payments (member_id);
create index payments_status_idx on public.payments (status);
create index payments_method_idx on public.payments (method);

create index class_sessions_date_idx on public.class_sessions (session_date, start_time);
create index class_sessions_class_idx on public.class_sessions (class_id);

create index bookings_session_idx
  on public.bookings (class_session_id) where status <> 'cancelled';
create index bookings_member_idx on public.bookings (member_id);

create index access_logs_checked_at_idx on public.access_logs (checked_at desc);
create index access_logs_member_idx on public.access_logs (member_id);
create index access_logs_decision_idx on public.access_logs (decision, checked_at desc);

-- -----------------------------------------------------------------------------
-- Helpers de autorización
-- SECURITY DEFINER para evitar recursión con las políticas de gym_users.
-- Se revoca EXECUTE de PUBLIC y solo se concede a authenticated.
-- -----------------------------------------------------------------------------
create or replace function public.current_gym_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.gym_users where id = (select auth.uid());
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select public.current_gym_role()) = 'admin', false);
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.current_gym_role()) in ('admin', 'receptionist'),
    false
  );
$$;

revoke all on function public.current_gym_role() from public;
revoke all on function public.is_admin() from public;
revoke all on function public.is_staff() from public;

grant execute on function public.current_gym_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;

-- -----------------------------------------------------------------------------
-- Perfil automático al crear un usuario en auth.users
-- El rol se toma de app_metadata (solo escribible por service_role),
-- nunca de user_metadata (editable por el usuario).
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_full_name text;
begin
  v_role := coalesce(new.raw_app_meta_data ->> 'role', 'receptionist');

  if v_role not in ('admin', 'receptionist') then
    v_role := 'receptionist';
  end if;

  v_full_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.gym_users (id, full_name, role)
  values (
    new.id,
    coalesce(v_full_name, split_part(coalesce(new.email, 'usuario'), '@', 1)),
    v_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.gym_users enable row level security;
alter table public.gym_config enable row level security;
alter table public.members enable row level security;
alter table public.memberships enable row level security;
alter table public.member_memberships enable row level security;
alter table public.payments enable row level security;
alter table public.classes enable row level security;
alter table public.class_sessions enable row level security;
alter table public.bookings enable row level security;
alter table public.access_logs enable row level security;

-- gym_users
create policy "gym_users_select_own_or_admin" on public.gym_users
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "gym_users_insert_admin" on public.gym_users
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "gym_users_update_admin" on public.gym_users
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "gym_users_delete_admin" on public.gym_users
  for delete to authenticated
  using ((select public.is_admin()));

-- gym_config
create policy "gym_config_select_authenticated" on public.gym_config
  for select to authenticated
  using (true);

create policy "gym_config_insert_admin" on public.gym_config
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "gym_config_update_admin" on public.gym_config
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "gym_config_delete_admin" on public.gym_config
  for delete to authenticated
  using ((select public.is_admin()));

-- members
create policy "members_select_authenticated" on public.members
  for select to authenticated
  using (true);

create policy "members_insert_staff" on public.members
  for insert to authenticated
  with check ((select public.is_staff()));

create policy "members_update_staff" on public.members
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "members_delete_admin" on public.members
  for delete to authenticated
  using ((select public.is_admin()));

-- memberships
create policy "memberships_select_authenticated" on public.memberships
  for select to authenticated
  using (true);

create policy "memberships_insert_admin" on public.memberships
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "memberships_update_admin" on public.memberships
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "memberships_delete_admin" on public.memberships
  for delete to authenticated
  using ((select public.is_admin()));

-- member_memberships
create policy "member_memberships_select_authenticated" on public.member_memberships
  for select to authenticated
  using (true);

create policy "member_memberships_insert_admin" on public.member_memberships
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "member_memberships_update_admin" on public.member_memberships
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "member_memberships_delete_admin" on public.member_memberships
  for delete to authenticated
  using ((select public.is_admin()));

-- payments
create policy "payments_select_authenticated" on public.payments
  for select to authenticated
  using (true);

create policy "payments_insert_staff" on public.payments
  for insert to authenticated
  with check ((select public.is_staff()));

create policy "payments_update_staff" on public.payments
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "payments_delete_admin" on public.payments
  for delete to authenticated
  using ((select public.is_admin()));

-- classes
create policy "classes_select_authenticated" on public.classes
  for select to authenticated
  using (true);

create policy "classes_insert_admin" on public.classes
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "classes_update_admin" on public.classes
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "classes_delete_admin" on public.classes
  for delete to authenticated
  using ((select public.is_admin()));

-- class_sessions
create policy "class_sessions_select_authenticated" on public.class_sessions
  for select to authenticated
  using (true);

create policy "class_sessions_insert_admin" on public.class_sessions
  for insert to authenticated
  with check ((select public.is_admin()));

create policy "class_sessions_update_admin" on public.class_sessions
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "class_sessions_delete_admin" on public.class_sessions
  for delete to authenticated
  using ((select public.is_admin()));

-- bookings
create policy "bookings_select_authenticated" on public.bookings
  for select to authenticated
  using (true);

create policy "bookings_insert_staff" on public.bookings
  for insert to authenticated
  with check ((select public.is_staff()));

create policy "bookings_update_staff" on public.bookings
  for update to authenticated
  using ((select public.is_staff()))
  with check ((select public.is_staff()));

create policy "bookings_delete_admin" on public.bookings
  for delete to authenticated
  using ((select public.is_admin()));

-- access_logs: lectura para staff; la escritura ocurre solo por RPC/servicio.
create policy "access_logs_select_staff" on public.access_logs
  for select to authenticated
  using ((select public.is_staff()));

-- -----------------------------------------------------------------------------
-- Privilegios (RLS restringe filas; los grants habilitan la tabla)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;

grant select, insert, update, delete on public.gym_users to authenticated;
grant select, insert, update, delete on public.gym_config to authenticated;
grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.memberships to authenticated;
grant select, insert, update, delete on public.member_memberships to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select, insert, update, delete on public.classes to authenticated;
grant select, insert, update, delete on public.class_sessions to authenticated;
grant select, insert, update, delete on public.bookings to authenticated;
grant select on public.access_logs to authenticated;
