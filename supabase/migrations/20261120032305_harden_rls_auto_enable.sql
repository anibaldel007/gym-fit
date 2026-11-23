-- =============================================================================
-- Fit IA — Endurecimiento de public.rls_auto_enable()
-- Supabase instala esta función como event trigger para habilitar RLS en tablas
-- nuevas. No debe ser invocable desde la API REST: los event triggers se
-- ejecutan con el owner de la función.
-- =============================================================================

revoke all on function public.rls_auto_enable() from public;
revoke all on function public.rls_auto_enable() from anon;
revoke all on function public.rls_auto_enable() from authenticated;
