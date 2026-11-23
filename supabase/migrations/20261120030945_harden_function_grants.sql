-- =============================================================================
-- Fit IA — Endurecimiento de permisos de funciones
-- Las funciones SECURITY DEFINER solo deben ser ejecutables por usuarios
-- autenticados. anon no puede invocarlas por RPC.
-- =============================================================================

revoke all on function public.current_gym_role() from anon;
revoke all on function public.is_admin() from anon;
revoke all on function public.is_staff() from anon;
revoke all on function public.handle_new_user() from anon;
revoke all on function public.handle_new_user() from authenticated;

grant execute on function public.current_gym_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;
