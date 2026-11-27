-- =============================================================================
-- Fit IA — Endurecimiento de grants de RPC y tablas de clases/reservas
--
-- 1) `revoke ... from public` no elimina los grants explícitos que Supabase
--    concede por defecto a `anon`, así que las RPC quedaban ejecutables sin
--    sesión (la función igual lanzaba insufficient_privilege). Se revocan
--    explícitamente para que el error llegue antes de evaluar la función.
-- 2) `authenticated` conservaba TRUNCATE por los privilegios por defecto de
--    Supabase. PostgREST no lo expone y la aplicación nunca lo usa, así que se
--    retira de todas las tablas y de los privilegios por defecto futuros.
-- =============================================================================

revoke execute on function public.save_class_session(uuid, uuid, date, time, integer) from anon;
revoke execute on function public.set_class_session_status(uuid, text) from anon;
revoke execute on function public.book_class_session(uuid, uuid) from anon;
revoke execute on function public.cancel_booking(uuid) from anon;
revoke execute on function public.set_booking_attendance(uuid, boolean) from anon;

revoke truncate on all tables in schema public from authenticated;

alter default privileges in schema public
  revoke truncate on tables from authenticated;
