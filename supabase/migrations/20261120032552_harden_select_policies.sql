-- =============================================================================
-- Fit IA — Las lecturas también exigen ser personal del gimnasio.
-- =============================================================================
-- Evita que una cuenta autenticada sin perfil (por ejemplo, un signup público
-- si estuviera habilitado) pueda leer datos del gimnasio. El recepcionista y el
-- administrador pasan is_staff(); cualquier otra cuenta no ve filas.
-- =============================================================================

alter policy "gym_config_select_authenticated" on public.gym_config
  using ((select public.is_staff()));

alter policy "members_select_authenticated" on public.members
  using ((select public.is_staff()));

alter policy "memberships_select_authenticated" on public.memberships
  using ((select public.is_staff()));

alter policy "member_memberships_select_authenticated" on public.member_memberships
  using ((select public.is_staff()));

alter policy "payments_select_authenticated" on public.payments
  using ((select public.is_staff()));

alter policy "classes_select_authenticated" on public.classes
  using ((select public.is_staff()));

alter policy "class_sessions_select_authenticated" on public.class_sessions
  using ((select public.is_staff()));

alter policy "bookings_select_authenticated" on public.bookings
  using ((select public.is_staff()));
