# SPEC 01 — Clases y reservas

> **Estado:** Approved
> **Depende de:** Etapas 1–3 del `IMPLEMENTATION_PLAN.md` (todavía no hay specs previas en `specs/`)
> **Fecha:** 2026-11-23
> **Objetivo:** Implementar el módulo de clases y reservas con calendario FullCalendar, CRUD de clases y sesiones, y reserva transaccional con control de cupos y validación de membresía vigente.

---

## Por qué existe esta spec

Los criterios de la Etapa 4 son de concurrencia: dos recepcionistas pulsando "Reservar"
al mismo tiempo no deben exceder el cupo ni duplicar la reserva. Eso no se puede
garantizar desde la UI ni con un `INSERT` suelto.

Por eso la spec mueve **todas** las escrituras de `class_sessions` y `bookings` a
funciones `SECURITY DEFINER` (RPC) y revoca los `INSERT`/`UPDATE`/`DELETE` directos de
esas dos tablas. El cliente solo lee; toda regla de negocio se evalúa en PostgreSQL.

---

## Alcance

**Dentro:**

- Catálogo de clases (nombre, instructor, duración, activa): listar, crear, editar,
  activar/desactivar y eliminar solo si no tiene sesiones.
- Programación de sesiones puntuales (fecha, hora, capacidad): crear, editar mientras
  esté `scheduled`, cancelar (cancela sus reservas) y completar.
- Pestaña "Calendario" en `/dashboard/classes` con FullCalendar v7 en vistas mes,
  semana y día, con color por estado y ocupación y detalle de sesión en Dialog.
- Detalle de sesión: datos, cupos reales, participantes y acciones (reservar, cancelar
  reserva, marcar asistencia, editar, cancelar y completar sesión).
- Reserva desde recepción/administración con búsqueda de miembro por nombre o CI,
  validación de membresía vigente y plan activo, y alta transaccional con bloqueo de
  cupo.
- Cancelar reserva y marcar/desmarcar asistencia.
- `/dashboard/bookings`: listado paginado con filtros por miembro, clase, estado y
  rango de fechas.
- Habilitar "Clases" y "Reservas" en el sidebar para ambos roles.
- Endurecimiento de grants en `class_sessions` y `bookings`.
- Script reproducible de prueba de concurrencia y documentación en `README.md`.

**Fuera del alcance (para specs futuras):**

- Generación recurrente de sesiones (patrón semanal por rango de fechas).
- Arrastrar o redimensionar sesiones en el calendario.
- Lista de espera cuando la sesión está llena.
- Portal del miembro: las reservas siempre las registra el personal del gimnasio.
- Notificaciones o recordatorios (WhatsApp y mensajería están prohibidos por `AGENTS.md`).
- Reportes y estadísticas de asistencia (Etapa 7).
- Límite de clases por plan: `memberships` no define cantidad de clases incluidas.
- Vínculo de la reserva con el control de acceso de la Etapa 6.

---

## Modelo de datos

No se crean tablas ni columnas. Se reutilizan `classes`, `class_sessions` y `bookings`
tal como están definidas en `AGENTS.md` §17 (`bookings` conserva exactamente sus
columnas, sin `registered_by`).

### Cambio de integridad

- `class_sessions.class_id`: la FK pasa de `ON DELETE CASCADE` a `ON DELETE RESTRICT`,
  para que eliminar una clase nunca borre sesiones ni reservas históricas.

### Funciones nuevas

Todas son `SECURITY DEFINER`, `SET search_path = ''`, con
`REVOKE ALL ... FROM public` y `GRANT EXECUTE ... TO authenticated`.

| Función | Firma | Retorno | Rol exigido |
| --- | --- | --- | --- |
| `save_class_session` | `(p_id uuid, p_class_id uuid, p_session_date date, p_start_time time, p_capacity integer)` | `(outcome text, session_id uuid)` | admin |
| `set_class_session_status` | `(p_id uuid, p_status text)` | `(outcome text, cancelled_bookings integer)` | admin |
| `book_class_session` | `(p_member_id uuid, p_class_session_id uuid)` | `(outcome text, booking_id uuid)` | admin, receptionist |
| `cancel_booking` | `(p_booking_id uuid)` | `(outcome text)` | admin, receptionist |
| `set_booking_attendance` | `(p_booking_id uuid, p_attended boolean)` | `(outcome text)` | admin, receptionist |

Si el usuario no está autenticado o no tiene el rol exigido, la función lanza
`insufficient_privilege`. Los rechazos de negocio **no** lanzan excepción: devuelven un
`outcome` estable que la Server Action traduce a un mensaje en español.

### Contrato de rechazos

| Función | Outcomes |
| --- | --- |
| `save_class_session` | `saved`, `invalid_capacity`, `class_not_found_or_inactive`, `session_not_found`, `session_not_editable`, `session_in_past`, `outside_opening_hours`, `slot_taken`, `capacity_below_bookings` |
| `set_class_session_status` | `updated`, `not_found`, `invalid_status`, `already_in_status`, `session_in_future` |
| `book_class_session` | `booked`, `member_not_found`, `member_inactive`, `membership_invalid`, `session_not_found`, `session_not_bookable`, `capacity_full`, `already_booked` |
| `cancel_booking` | `cancelled`, `not_found`, `already_cancelled`, `not_cancellable` |
| `set_booking_attendance` | `updated`, `not_found`, `not_confirmed`, `session_in_future`, `revert_window_closed` |

### Reglas que viven en las funciones

- **Cupo:** `book_class_session` bloquea la fila de la sesión con
  `SELECT ... FROM public.class_sessions WHERE id = p_class_session_id FOR UPDATE`
  antes de contar. Ocupados = reservas con `status <> 'cancelled'`. Si
  `ocupados >= capacity` → `capacity_full`.
- **Duplicados:** el `UNIQUE (member_id, class_session_id)` sigue siendo la última
  barrera. Si la fila existe en `cancelled`, se reactiva a `confirmed`
  (`created_at = now()`) en lugar de insertar otra. Si ya está `confirmed` o
  `attended` → `already_booked`. Una violación `unique_violation` inesperada también
  devuelve `already_booked`.
- **Membresía:** el miembro debe existir, estar `active`, y tener una suscripción
  `status = 'active'` con plan `is_active` y `start_date <= hoy_local <= end_date`.
- **Tiempo:** todas las comparaciones usan `now() AT TIME ZONE gym_config.timezone`
  (nunca `now()` crudo). No se reserva una sesión ya iniciada y no se guarda una sesión
  pasada. El inicio debe caer dentro de `opening_time`/`closing_time` y
  `start_time + duration_minutes` no debe pasar del cierre.
- **Sesión reservable:** `status = 'scheduled'` y la clase `is_active`.
- **Edición de sesión:** solo si está `scheduled`. No se puede bajar la capacidad por
  debajo de las reservas ocupadas. `(class_id, session_date, start_time)` duplicado →
  `slot_taken` (constraint existente).
- **Cancelar sesión:** `scheduled → cancelled` y, en la misma transacción, todas sus
  reservas `confirmed`/`attended` pasan a `cancelled`. Devuelve cuántas se cancelaron.
- **Completar sesión:** `scheduled → completed`, solo si `session_date <= hoy_local`.
  `cancelled` y `completed` son estados terminales.
- **Asistencia:** `confirmed → attended` solo en sesiones `scheduled`/`completed` con
  `session_date <= hoy_local`. Revertir `attended → confirmed` solo si
  `session_date = hoy_local`. Las reservas canceladas no se tocan.
- **Cancelar reserva:** solo `confirmed → cancelled`. Una reserva `attended` primero se
  revierte a `confirmed`.

### Hardening de grants

```sql
revoke insert, update, delete on public.class_sessions from authenticated;
revoke insert, update, delete on public.bookings from authenticated;
```

`SELECT` se mantiene para ambos roles (las políticas RLS de lectura no cambian). Las
escrituras pasan solo por las RPC. Las políticas `INSERT`/`UPDATE` existentes se dejan
como defensa en profundidad.

### Datos derivados (sin objetos nuevos)

La ocupación se calcula en `src/services/*` con dos consultas y se combina en memoria:
sesiones del rango + reservas de esas sesiones con `status <> 'cancelled'`. No se crea
una vista porque PostgREST no puede embeber una vista sin relación FK declarada.

---

## Plan de implementación

1. **Migración de sesiones.** Crear
   `supabase/migrations/<timestamp>_class_session_rpcs.sql` con el cambio de FK a
   `RESTRICT`, `save_class_session`, `set_class_session_status` y los grants. Aplicar con
   `supabase db push` y regenerar `src/types/database.ts`. Verificar por SQL: crear una
   sesión como admin devuelve `saved`; como recepcionista lanza `insufficient_privilege`.
2. **Tipos y validaciones.** `src/types/classes.ts` y `src/types/bookings.ts`;
   `CLASS_SESSION_STATUS_LABELS` en `src/types/domain.ts`;
   `src/lib/validations/class.ts` (clase y sesión con Zod) y
   `src/lib/validations/booking.ts`; helpers de hora en `src/lib/utils/date.ts`
   (`formatTimeValue`, `sessionStartsAt`).
3. **Catálogo de clases.** `src/services/classes.ts`, `src/actions/classes.ts`
   (`saveClass`, `setClassActive`, `deleteClass` con guardia de sesiones) y la pestaña
   "Clases" con tarjetas, `ClassFormDialog` y `ClassStatusAlert`. La página
   `/dashboard/classes` ya funciona con el catálogo real.
4. **Programación de sesiones.** `SessionFormDialog`, panel "Próximas sesiones" y
   `SessionDetailDialog` (datos y cupos calculados). La acción de guardado llama a
   `save_class_session`; cancelar/completar llaman a `set_class_session_status`.
5. **Migración de reservas.** `supabase/migrations/<timestamp>_booking_rpcs.sql` con
   `book_class_session`, `cancel_booking`, `set_booking_attendance` y los grants de
   `bookings`. Regenerar tipos y verificar el contrato por SQL.
6. **Backend de reservas.** `src/services/bookings.ts` (`getBookingsPage`,
   `getSessionParticipants`, `searchBookableMembers`) y `src/actions/bookings.ts`
   (`bookSession`, `cancelBooking`, `setAttendance`, `searchMembers`) con el mapeo de
   `outcome` a mensaje y `revalidatePath` de clases, reservas, panel y perfil.
7. **Reservar desde el detalle de sesión.** `BookingDialog` con búsqueda de miembro
   (mínimo 2 caracteres, debounce de 300 ms), estado de la membresía y botón Reservar;
   lista de participantes con acciones de cancelar y asistencia. Toasts y estados de
   carga.
8. **Calendario.** Instalar `@fullcalendar/react@7` y `temporal-polyfill`; crear
   `src/app/api/class-sessions/route.ts` (GET `from`/`to`, máximo 62 días, sesión
   requerida) y `ClassesCalendar` como Client Component con vistas
   `dayGridMonth`/`timeGridWeek`/`timeGridDay`, locale `es` y `eventClick` → detalle.
   Unir las dos pestañas en `/dashboard/classes`.
9. **Listado de reservas.** `/dashboard/bookings` con filtros por texto (miembro),
   clase, estado y rango de fechas, tabla con TanStack Table v9, paginación de 15 y
   acciones de cancelar/asistencia.
10. **Navegación y estados.** Reemplazar los ítems "upcoming" del sidebar por enlaces
    reales; `loading.tsx` con skeletons y estados vacíos para clases y reservas.
11. **Prueba de concurrencia y documentación.** `scripts/check-booking-concurrency.mjs`
    (login real con email/contraseña, N peticiones simultáneas al RPC sobre una sesión de
    capacidad 1) y sección "Clases y reservas" en `README.md`. Marcar la Etapa 4 en
    `IMPLEMENTATION_PLAN.md` solo después de verificar los criterios.

---

## Criterios de aceptación

- [ ] `/dashboard/classes` abre con las pestañas "Calendario" y "Clases" y datos reales de Supabase.
- [ ] Un admin crea, edita, activa y desactiva una clase; los cambios se reflejan sin recargar manualmente.
- [ ] Eliminar una clase sin sesiones funciona; con sesiones devuelve un error que sugiere desactivarla.
- [ ] Un admin programa una sesión con fecha, hora y capacidad; aparece en el calendario y en "Próximas sesiones".
- [ ] Programar una sesión en el pasado devuelve `session_in_past` y la UI muestra el mensaje.
- [ ] Programar una sesión fuera del horario de apertura/cierre devuelve `outside_opening_hours`.
- [ ] Repetir `(clase, fecha, hora)` devuelve `slot_taken` y no duplica la sesión.
- [ ] Se puede editar una sesión `scheduled`; una `cancelled` o `completed` no es editable.
- [ ] No se puede reducir la capacidad por debajo de las reservas ocupadas.
- [ ] El calendario muestra vistas mes, semana y día con locale `es` y colorea sesiones programadas, llenas, completadas y canceladas de forma distinguible.
- [ ] Hacer clic en un evento abre el detalle con datos, cupos ocupados/disponibles y participantes reales.
- [ ] La ocupación mostrada coincide con `capacity - reservas no canceladas` en todas las vistas.
- [ ] Reservar un miembro con membresía vigente descuenta un cupo de inmediato.
- [ ] Un miembro inactivo, sin suscripción vigente o con plan desactivado no puede reservar (`member_inactive` / `membership_invalid`).
- [ ] Reservar dos veces al mismo miembro en la misma sesión devuelve `already_booked`.
- [ ] Cancelar una reserva la marca `cancelled`, libera el cupo y permite volver a reservar reactivando la misma fila.
- [ ] `set_booking_attendance` marca `attended` solo en sesiones de hoy o pasadas y rechaza sesiones futuras.
- [ ] Cancelar una sesión cancela todas sus reservas confirmadas y el toast indica cuántas.
- [ ] Completar una sesión futura se rechaza; completar una de hoy o pasada funciona.
- [ ] `/dashboard/bookings` filtra por miembro, clase, estado y rango de fechas, y pagina de 15 en 15.
- [x] `src/services/*` no expone datos de reservas a usuarios sin sesión: `/api/class-sessions` responde `401` sin autenticación.
- [x] Las tablas `class_sessions` y `bookings` rechazan `INSERT`/`UPDATE`/`DELETE` directos con la clave pública, aun siendo admin.
- [ ] Un recepcionista no puede programar ni cancelar sesiones aunque fuerce la petición: `save_class_session` lanza `insufficient_privilege`.
- [ ] `node scripts/check-booking-concurrency.mjs` con N contendientes por una plaza devuelve exactamente 1 `booked` y N-1 `capacity_full`.
- [x] `npm run lint`, `npm run typecheck` y `npm run build` terminan sin errores.

---

## Decisiones

- **Sí:** FullCalendar v7 (`@fullcalendar/react@7` + `temporal-polyfill`). Es la versión
  vigente, declara React 19 y agrupa dayGrid/timeGrid en subpaths del mismo paquete.
  Se descarta v6 (paquetes separados, peer sin React 19) y el calendario propio (más
  código para el mismo resultado).
- **Sí:** solo sesiones puntuales. La recurrencia añade un asistente y validaciones de
  franjas que merecen su propia spec.
- **Sí:** admin programa clases y sesiones; recepción consulta y gestiona reservas. Ya
  coincide con las políticas RLS vigentes.
- **Sí:** escrituras de sesiones y reservas solo por RPC con grants revocados. Sin esto,
  un `INSERT` directo por PostgREST saltaría el cupo y el criterio de concurrencia sería
  decorativo.
- **Sí:** reactivar la reserva cancelada en vez de borrarla. El `UNIQUE` la bloquea y
  reactivarla conserva el rastro sin filas huérfanas.
- **Sí:** `outcome` como valor de retorno en lugar de `RAISE` para rechazos de negocio.
  Los mensajes son estables y no dependen de parsear texto de excepción. Las excepciones
  quedan solo para falta de permisos o errores reales.
- **Sí:** las sesiones no se borran, se cancelan o completan. Borrarlas destruiría el
  historial de reservas.
- **Sí:** FK `class_sessions.class_id` a `RESTRICT`. Impide que un `DELETE` directo
  borre historial por cascada.
- **No:** arrastrar/redimensionar en el calendario. Reprogramar con reservas vivas exige
  confirmaciones que el formulario ya cubre.
- **No:** columna `bookings.registered_by`. `AGENTS.md` §17 fija las columnas y la
  auditoría de reservas no es un criterio de la etapa.
- **No:** vista de ocupación. PostgREST no embebe vistas sin FK declarada; dos consultas
  y un `Map` son suficientes para el volumen del gimnasio.
- **Sí:** listado de reservas por defecto en los próximos 30 días, orden ascendente por
  fecha y hora. Es el uso operativo diario; el rango se amplía con los filtros.
- **Sí:** todos los cálculos de fecha/hora en SQL con `gym_config.timezone`. El cliente
  solo formatea.
- **No:** lista de espera y notificaciones. Fuera de alcance por decisión explícita.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| FullCalendar 7 es un major reciente: CSS y API de plugins cambiaron respecto a v6. | Importar solo de `@fullcalendar/react` y sus subpaths; CSS en el componente cliente; si Turbopack falla con los estilos, importarlos en el `layout.tsx` del módulo. |
| Carrera entre bajar la capacidad y una reserva simultánea. | `save_class_session` y `book_class_session` bloquean la misma fila con `FOR UPDATE` y cuentan dentro de la transacción. |
| Reprogramar una sesión con reservas ya hechas. | Solo se permite cambiar fecha/hora si la franja no choca con `UNIQUE (class_id, session_date, start_time)`; las reservas se conservan y el detalle muestra la nueva hora. |
| Cancelar una sesión con reservas por error. | `AlertDialog` con el conteo explícito y el RPC devuelve cuántas reservas canceló. |
| Zona horaria del navegador distinta a la del gimnasio. | Reglas en SQL con la zona de `gym_config`; los eventos del calendario viajan como fecha/hora local del gimnasio sin sufijo de zona. |
| Rango de calendario demasiado grande. | El Route Handler valida con Zod y rechaza rangos mayores a 62 días. |
| Dependencia de un solo archivo de tipos generado. | Regenerar `src/types/database.ts` en los pasos 1 y 5 y compilar con `typecheck` antes de seguir. |

---

## Lo que **no** está en esta spec

- Sesiones recurrentes y plantillas semanales.
- Arrastrar, redimensionar o crear sesiones dibujando en el calendario.
- Lista de espera y promoción automática al liberarse un cupo.
- Reservas desde un portal del miembro.
- Notificaciones, recordatorios o mensajería.
- Estadísticas y reportes de asistencia.
- Límites de clases por plan de membresía.
- Integración de la reserva con el control de acceso físico.

Cada uno de esos puntos, si llega, va en su propia spec.

---

## Resultado de verificación

> Informe de verificación · 2026-11-26 · rama `spec-01-clases-y-reservas` · commit `ab043f0`
> Comandos ejecutados: `npm run lint`, `npm run typecheck`, `npm run build`,
> `curl` contra `http://127.0.0.1:3123/api/class-sessions`, consultas SQL de solo
> lectura vía Supabase MCP (`information_schema`, `pg_proc`, `pg_constraint`).
> No se modificó la base de datos remota ni se ejecutaron migraciones.

| # | Criterio | Resultado | Evidencia |
| --- | --- | --- | --- |
| 1 | `/dashboard/classes` abre con pestañas y datos reales | BLOQUEADO (solo estático) | `src/app/(dashboard)/dashboard/classes/page.tsx:26-34` consulta `getClassesCatalog`, `getUpcomingSessions` y `getClassOptions`; `src/components/classes/classes-tabs.tsx:15-24` define «Calendario» y «Clases». Sin credenciales no se abrió la ruta autenticada; sin sesión `/dashboard/classes` responde `307` a `/login` (curl). |
| 2 | Admin crea, edita, activa y desactiva una clase; cambios sin recarga manual | BLOQUEADO (solo estático) | `src/actions/classes.ts:30-132` (`saveClass`, `setClassActive`) y `:20-23` (`revalidatePath`); `src/components/classes/class-form-dialog.tsx:86-88` y `class-status-alert.tsx:47-53` (`router.refresh`). No se ejecutaron las mutaciones. |
| 3 | Eliminar clase sin sesiones funciona; con sesiones sugiere desactivar | BLOQUEADO (solo estático) | `src/actions/classes.ts:150-165` (guardia de sesiones) y `:175-179` (error `23503` con sugerencia); `src/components/classes/class-card.tsx:192-194`. La FK `class_sessions_class_id_fkey` es `RESTRICT` en la base remota (consulta a `pg_constraint`). No se ejecutó el borrado. |
| 4 | Admin programa sesión y aparece en calendario y «Próximas sesiones» | BLOQUEADO (solo estático) | `src/actions/classes.ts:229-276` llama a `save_class_session`; `src/services/classes.ts:197-227` alimenta «Próximas sesiones»; `src/components/classes/classes-calendar.tsx:125-183` carga el rango del calendario. Sin ejecución autenticada. |
| 5 | Sesión en el pasado devuelve `session_in_past` y la UI lo muestra | BLOQUEADO (solo estático) | `supabase/migrations/20261123195003_class_session_rpcs.sql:90-93` devuelve `session_in_past`; `src/actions/classes.ts:201` lo traduce a mensaje. No se invocó el RPC. |
| 6 | Sesión fuera del horario devuelve `outside_opening_hours` | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:95-102`; mensaje en `src/actions/classes.ts:202-203`. No se invocó el RPC. |
| 7 | Repetir `(clase, fecha, hora)` devuelve `slot_taken` y no duplica | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:117-135` captura `unique_violation`; la restricción `class_sessions_unique_slot` existe en `20261120030902_initial_schema.sql:133` y en la base remota. No se intentó una inserción duplicada. |
| 8 | Editar sesión `scheduled`; `cancelled`/`completed` no editable | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:64-80` devuelve `session_not_editable`; la UI solo muestra «Editar» si `status === "scheduled"` (`src/components/classes/session-detail-dialog.tsx:73-74, 235-240`). No se ejecutó la edición. |
| 9 | No reducir capacidad por debajo de reservas ocupadas | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:104-115` cuenta reservas no canceladas y devuelve `capacity_below_bookings`. No se ejecutó la edición. |
| 10 | Calendario con vistas mes/semana/día, locale `es` y colores distinguibles | BLOQUEADO (solo estático) | `src/components/classes/classes-calendar.tsx:39-60` define colores por estado/lleno; `:257-270` registra `dayGridPlugin`, `timeGridPlugin`, `locale={esLocale}` y las tres vistas. No se renderizó en navegador autenticado. |
| 11 | Clic en evento abre detalle con datos, cupos y participantes reales | BLOQUEADO (solo estático) | `src/components/classes/classes-calendar.tsx:185-191` (`eventClick`); `session-detail-dialog.tsx:110-204`; participantes desde `src/services/bookings.ts:227-261`. Requiere interacción real. |
| 12 | Ocupación coincide con `capacity - reservas no canceladas` en todas las vistas | BLOQUEADO (solo estático) | `src/services/classes.ts:56-86` cuenta reservas con `.neq("status", "cancelled")`; `:88-108` calcula `bookedCount`; `classes-calendar.tsx:70-103`, `upcoming-sessions.tsx:110-155` y `session-detail-dialog.tsx:67-72` derivan cupos de ese valor. No se comparó contra datos reales en pantalla. |
| 13 | Reservar miembro con membresía vigente descuenta un cupo de inmediato | BLOQUEADO (solo estático) | `supabase/migrations/20261124021957_booking_rpcs.sql:11-142`; `src/actions/bookings.ts:92-131`; `src/components/bookings/session-participants.tsx:291-301` recarga participantes y revalida. No se creó una reserva. |
| 14 | Miembro inactivo, sin suscripción o con plan desactivado no puede reservar | BLOQUEADO (solo estático) | Migración `20261124021957_booking_rpcs.sql:67-94` devuelve `member_inactive` o `membership_invalid`; mensajes en `src/actions/bookings.ts:60-72`. No se invocó el RPC con esos casos. |
| 15 | Reservar dos veces al mismo miembro devuelve `already_booked` | BLOQUEADO (solo estático) | Migración `20261124021957_booking_rpcs.sql:96-106` y `:130-138`; restricción `bookings_unique_member_session` en `20261120030902_initial_schema.sql:146` (también presente en la base remota). No se intentó la segunda reserva. |
| 16 | Cancelar reserva libera cupo y permite reactivar la misma fila | BLOQUEADO (solo estático) | Migración `20261124021957_booking_rpcs.sql:119-128` reactiva la reserva `cancelled`; `:151-190` implementa `cancel_booking`. No se ejecutó el ciclo cancelar/volver a reservar. |
| 17 | `set_booking_attendance` solo hoy/pasado y rechaza futuro | BLOQUEADO (solo estático) | Migración `20261124021957_booking_rpcs.sql:201-279`: exige sesión `scheduled`/`completed`, `session_date <= v_today` para marcar y `session_date = v_today` para revertir. No se ejecutó con reservas reales. |
| 18 | Cancelar sesión cancela reservas y el toast indica cuántas | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:212-221` cancela `confirmed`/`attended` y devuelve `cancelled_bookings`; `src/actions/classes.ts:278-316`; toast en `session-detail-dialog.tsx:89-97`. No se canceló una sesión real. |
| 19 | Completar sesión futura se rechaza; hoy o pasada funciona | BLOQUEADO (solo estático) | Migración `20261123195003_class_session_rpcs.sql:203-206` devuelve `session_in_future`; la UI solo habilita «Completar» con `session_date <= today` (`session-detail-dialog.tsx:75-78`). No se ejecutó el cambio de estado. |
| 20 | `/dashboard/bookings` filtra por miembro, clase, estado y fechas; pagina de 15 | BLOQUEADO (solo estático) | `src/app/(dashboard)/dashboard/bookings/page.tsx:67-142`; `src/services/bookings.ts:22` (`BOOKINGS_PAGE_SIZE = 15`) y `:133-221`; `src/components/bookings/bookings-filters.tsx:118-255`. No se navegó con sesión real. |
| 21 | `/api/class-sessions` responde `401` sin autenticación | PASS (verificado) | `src/app/api/class-sessions/route.ts:12-20` devuelve `401` si `getAuthState()` es `unauthenticated`. Ejecutado con `npm start -p 3123` y `curl`: `HTTP/1.1 401 Unauthorized` con `{"error":"Debes iniciar sesión para consultar el calendario."}`. |
| 22 | `class_sessions` y `bookings` rechazan `INSERT`/`UPDATE`/`DELETE` directos con la clave pública, aun siendo admin | PASS (verificado) | Consulta de solo lectura a `information_schema.role_table_grants`: `authenticated` solo tiene `SELECT`, `REFERENCES`, `TRIGGER` y `TRUNCATE` sobre ambas tablas; no tiene `INSERT`, `UPDATE` ni `DELETE`. Coincide con `20261123195003_class_session_rpcs.sql:231` y `20261124021957_booking_rpcs.sql:288`. |
| 23 | Recepcionista no puede programar ni cancelar sesiones aunque fuerce la petición | BLOQUEADO (solo estático) | `20261123195003_class_session_rpcs.sql:44-46` y `:164-166` lanzan `insufficient_privilege` si `is_admin()` es falso; la definición remota de `is_admin()` lee `gym_users.role` por `auth.uid()`. No se dispone de credenciales de recepcionista para forzar la petición. |
| 24 | `node scripts/check-booking-concurrency.mjs` devuelve 1 `booked` y N-1 `capacity_full` | BLOQUEADO (solo estático) | `scripts/check-booking-concurrency.mjs:574-639` implementa N peticiones simultáneas y valida `booked === 1`, `capacity_full === N-1` y una sola reserva viva; documentado en `README.md:199-217`. No se ejecutó porque requiere credenciales reales y crea datos de prueba en la base remota. `IMPLEMENTATION_PLAN.md:253-255` afirma una ejecución previa con 10 contendientes, pero no es reproducible en esta sesión. |
| 25 | `npm run lint`, `npm run typecheck` y `npm run build` sin errores | PASS (verificado) | Los tres comandos terminaron con código 0: ESLint sin salida, `tsc --noEmit` sin errores y `next build` con «Compiled successfully in 8.6s», TypeScript finalizado y `/api/class-sessions`, `/dashboard/classes` y `/dashboard/bookings` como rutas dinámicas (`ƒ`). |

**Resumen:** 3 PASS · 0 FAIL · 22 BLOQUEADOS sobre 25 criterios.

**Context7:** `/vercel/next.js` (proyecto 16.4.6; Context7 sirvió documentación actual al no tener indexada esa versión) para Route Handlers con verificación de sesión y `revalidatePath` en Server Actions; `/supabase/ssr` 0.12.7 para `createServerClient` con `getAll`/`setAll` y `getClaims`; `/supabase/supabase` (proyecto `@supabase/supabase-js` 2.119.2) para `rpc()` y `maybeSingle()`; `/reactjs/react.dev` (proyecto React 19.3.0; documentación actual) para `useTransition` con Server Actions y debounce con `useEffect`.

**Pendientes para desbloquear:**
1. Abrir `/dashboard/classes` y `/dashboard/bookings` con una sesión real de admin y otra de recepcionista, con datos reales, y comprobar pestañas, calendario, colores, detalle, ocupación, filtros y paginación (criterios 1, 2, 4, 10, 11, 12, 20).
2. Ejecutar los flujos de mutación con un admin: crear/editar/activar/desactivar/eliminar clase, programar sesión pasada/fuera de horario/duplicada, editar sesión, bajar capacidad, cancelar/completar sesión (criterios 2, 3, 5–9, 18, 19).
3. Ejecutar reservas reales: membresía vigente, miembro inactivo, sin suscripción, plan desactivado, duplicado, cancelar y volver a reservar, asistencia y reversión (criterios 13–17).
4. Ejecutar `CONCURRENCY_EMAIL=... CONCURRENCY_PASSWORD=... npm run check-booking-concurrency -- --contenders 10` y conservar la salida (criterio 24).
5. Forzar `save_class_session` y `set_class_session_status` con una cuenta recepcionista y confirmar `insufficient_privilege` (criterio 23).

**Herramientas añadidas tras la verificación (2026-11-27):**

- `npm run verify:classes-bookings` automatiza los criterios de backend (3, 5–9, 12–19, 20 en su capa de datos, 21, 22, 23 y el hardening `H1`). Los criterios de interfaz (1, 2, 10, 11), la concurrencia (24) y los comandos de calidad (25) quedan como `MANUAL` porque requieren navegador o procesos externos.
- `supabase/migrations/20261127103000_harden_anon_execute_and_truncate.sql` revoca `EXECUTE` de `anon` sobre las RPC y `TRUNCATE` de `authenticated` sobre las tablas. Está pendiente de `db push`; hasta aplicarla, el script marca `H1` como fallo.

**Observaciones de seguridad (no son fallos de los criterios):**
- La consulta de privilegios muestra que `anon` conserva `EXECUTE` sobre las cinco RPC. Las funciones validan `is_admin()`/`is_staff()` y lanzan `insufficient_privilege` sin sesión, pero conviene revocar `EXECUTE` de `anon` como defensa en profundidad.
- `authenticated` conserva `TRUNCATE` sobre `class_sessions` y `bookings`. PostgREST no expone `TRUNCATE`, pero es un privilegio que podría eliminarse si no se usa.
