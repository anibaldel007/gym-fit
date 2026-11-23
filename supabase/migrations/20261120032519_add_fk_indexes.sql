-- =============================================================================
-- Fit IA — Índices para claves foráneas consultadas en reportes
-- =============================================================================

create index if not exists member_memberships_registered_by_idx
  on public.member_memberships (registered_by);

create index if not exists payments_member_membership_idx
  on public.payments (member_membership_id);

create index if not exists payments_registered_by_idx
  on public.payments (registered_by);

create index if not exists access_logs_user_idx
  on public.access_logs (user_id);
