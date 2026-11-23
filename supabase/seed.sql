-- =============================================================================
-- Fit IA — Seed opcional de desarrollo
-- =============================================================================
-- Este archivo NO se ejecuta automáticamente. Úsalo solo en un entorno local o
-- de pruebas. No inserta miembros, pagos ni accesos ficticios.
--
-- La configuración inicial del gimnasio ya se crea en la migración
-- 20261120030902_initial_schema.sql. Este bloque solo repara el caso de una
-- base de datos sin fila de configuración.
-- =============================================================================

insert into public.gym_config (gym_name, timezone, opening_time, closing_time)
values ('Fit IA', 'America/La_Paz', '06:00', '22:00')
on conflict (is_singleton) do nothing;

-- -----------------------------------------------------------------------------
-- Planes de ejemplo (descomenta solo en desarrollo local)
-- No los cargues en producción: los planes reales se crean desde el panel.
-- -----------------------------------------------------------------------------
-- insert into public.memberships (name, price, duration_days, benefits)
-- values
--   ('Mensual', 250.00, 30, array['Acceso libre al gimnasio', 'Rutina básica']),
--   ('Trimestral', 650.00, 90, array['Acceso libre', 'Rutina personalizada']),
--   ('Anual', 2200.00, 365, array['Acceso libre', 'Evaluación física', 'Rutina personalizada'])
-- on conflict do nothing;
