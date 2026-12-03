-- Índices de apoyo para los reportes (SPEC 05).
-- Solo se añaden índices: no hay tablas, columnas, políticas ni grants nuevos.

create index if not exists members_created_at_idx
  on public.members (created_at desc);

create index if not exists member_memberships_created_at_idx
  on public.member_memberships (created_at desc);

-- El índice existente de bookings es parcial (status <> 'cancelled');
-- el reporte de reservas incluye canceladas.
create index if not exists bookings_session_all_idx
  on public.bookings (class_session_id);
