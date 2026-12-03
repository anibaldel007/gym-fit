# IMPLEMENTATION_PLAN — Fit IA

Plan de implementación por etapas para **Fit IA**, sistema de administración y control de
acceso para gimnasios. Documento vivo: se actualiza al cerrar cada etapa.

---

## 1. Auditoría inicial del repositorio

Fecha de análisis: 19/11/2026

| Elemento | Estado encontrado |
| --- | --- |
| Framework | Next.js 16.4.6 (App Router, Turbopack) |
| React | 19.3.0 |
| TypeScript | 5.x, `strict: true` |
| Estilos | Tailwind CSS 4.3.3 (`@import "tailwindcss"`, sin `tailwind.config`) |
| UI | shadcn/ui inicializado (`components.json`, estilo `radix-nova`) |
| Estructura | Solo `app/` en la raíz con la página de ejemplo de create-next-app |
| Base de datos | No configurada (sin `supabase/`, sin migraciones, sin `.env.local`) |
| Autenticación | No implementada |
| Módulos de negocio | Ninguno |
| Calidad | ESLint 9 + `eslint-config-next`; sin scripts de typecheck |

Conclusión: proyecto vacío a nivel funcional. Todo el sistema Fit IA está por construir.

---

## 2. Decisiones técnicas

1. **Estructura `src/`**: el código se mueve a `src/app`, `src/components`, `src/lib`,
   `src/services`, `src/actions`, `src/types`, `src/hooks`. Alias `@/*` → `src/*`.
2. **Server Components por defecto**; `"use client"` solo para interacción (voz,
   calendario, formularios, tablas interactivas).
3. **Acceso a datos centralizado** en `src/services/*` (server-only). Ningún componente
   visual contiene consultas SQL/Supabase.
4. **Mutaciones** vía Server Actions en `src/actions/*`, validadas con Zod y con
   verificación de rol en el servidor. Route Handlers solo para exportaciones
   (CSV), voz/health y futuros endpoints de hardware.
5. **Reglas críticas en PostgreSQL**: renovaciones de membresía y autorización de acceso
   se implementan como funciones `SECURITY DEFINER` (RPC) dentro de transacciones, para
   que el cliente no pueda forzar resultados.
6. **Timezone**: `America/La_Paz` por defecto, leída desde `gym_config`.
7. **Seguridad**: RLS activo en todas las tablas; `service_role` solo en scripts
   administrativos de servidor (creación del primer administrador).
8. **UI**: shadcn/ui + Lucide + Plus Jakarta Sans. Tema claro/oscuro con tokens CSS,
   verde de marca `#22c55e`, sidebar oscuro `#0f0f0f`.
9. **Proxy (ex middleware)**: en Next.js 16 el archivo es `src/proxy.ts` con export
   `proxy`. Se usa para refrescar la sesión de Supabase y hacer chequeos optimistas de
   sesión, nunca como única autorización (la autorización real vive en servidor + RLS).
10. **Cache Components está activado** (`cacheComponents: true` en `next.config.ts`):
    leer la sesión (`cookies()`) fuera de un `<Suspense>` es error de build. El layout
    del dashboard usará `export const instant = false` o límites `<Suspense>` con
    `use cache: private` para el usuario actual; el resto del panel se renderiza por
    request con datos de Supabase.

---

## 3. Arquitectura objetivo

```
src/
  app/
    (public)/
      page.tsx                 # Landing
      login/page.tsx           # Inicio de sesión
      forgot-password/page.tsx # Recuperación
    (dashboard)/
      dashboard/…              # Panel y módulos
    actions/                   # (opcional) acciones colocalizadas
    api/                       # Route Handlers (CSV, voz, hardware)
  components/
    ui/                        # shadcn/ui
    layout/                    # Sidebar, Header, Brand
    landing/                   # Secciones de la landing
    dashboard/ members/ memberships/ classes/ bookings/ payments/ access-control/ reports/
  lib/
    supabase/                  # client.ts, server.ts, admin.ts, session.ts
    validations/               # esquemas Zod
    utils/                     # helpers (fechas, moneda, CI, CSV)
  services/                    # consultas y operaciones de datos (solo servidor)
  actions/                     # Server Actions por dominio
  hooks/                       # hooks de cliente (voz, debounce, filtros)
  types/                       # tipos de dominio y de base de datos
supabase/
  migrations/                  # migraciones SQL versionadas
  seed.sql                     # datos iniciales de desarrollo
src/proxy.ts                   # Next 16: refresco de sesión + chequeo optimista
```

---

## 4. Etapas

### ETAPA 1 — Configuración inicial, diseño y landing ✅ completada

**Objetivo:** base técnica y visual lista, sin lógica de negocio.

- [x] Reubicar el proyecto a `src/` y ajustar alias de TypeScript.
- [x] Inicializar shadcn/ui (estilo radix, Lucide, CSS variables).
- [x] Instalar dependencias base de UI (Radix, CVA, `cn`, sonner, next-themes, tw-animate).
- [x] Definir sistema de diseño en `globals.css` (marca, estados, sidebar, gráficos).
- [x] Cargar Plus Jakarta Sans y metadatos en español (`lang="es"`).
- [x] Crear estructura de carpetas por dominio.
- [x] Construir landing pública (hero, funcionalidades, control de acceso, módulos, CTA, footer).
- [x] Página `/login` informativa: la autenticación se habilita en la Etapa 2 (no simula login).
- [x] `.env.example`, README y este plan.
- [x] Verificación final: `npm run lint`, `npm run typecheck`, `npm run build`.

**Criterios de aceptación:** landing responsive y coherente con la identidad Fit IA; sin
errores de TypeScript, ESLint ni build; sin secretos ni datos ficticios usados como
sustituto de base de datos.

---

### ETAPA 2 — Supabase, esquema, RLS y autenticación ✅ completada

**Objetivo:** base de datos real, roles y rutas protegidas.

- [x] Instalar `@supabase/supabase-js`, `@supabase/ssr`, `zod`, `react-hook-form`,
  `@hookform/resolvers`.
- [x] Clientes `browser` y `server` (con `cookies()`) y `src/proxy.ts` para refrescar
  la sesión (patrón `updateSession` de `@supabase/ssr`).
- [x] Migraciones en `supabase/migrations`:
  1. `gym_users`, `gym_config` + trigger `handle_new_user`.
  2. `members`, `memberships`, `member_memberships`.
  3. `payments`, `classes`, `class_sessions`, `bookings`, `access_logs`.
  4. Índices, `CHECK`, `UNIQUE` (CI, reserva por sesión) y FKs.
  5. Funciones auxiliares `current_gym_role()`, `is_admin()`, `is_staff()`.
  6. RLS por rol en todas las tablas + grants endurecidos.
- [x] Login con email/contraseña (Server Action + validación Zod), logout, recuperación
  de contraseña (`/forgot-password` + `/reset-password` + `/auth/callback`).
- [x] Protección: `/dashboard/**` requiere sesión; el layout del panel revalida la
  sesión en servidor. La restricción por rol se aplicará en cada módulo de la Etapa 3+.
- [x] Script documentado `npm run create-admin` (solo servidor, `service_role`).
- [x] `supabase/seed.sql` opcional, sin datos ficticios por defecto.
- [x] Endurecimiento: `rls_auto_enable()` sin EXECUTE por RPC y trigger
  `handle_new_user` que solo crea perfiles para cuentas con `app_metadata.role`
  asignado desde el servidor.
- [x] Panel base `/dashboard` con datos reales (sesión, configuración y conteos vía RLS),
  estado de carga (`loading.tsx`) y de error (`error.tsx`).
- [x] Primer administrador creado con `npm run create-admin` (rol `admin` en
  `app_metadata`), login verificado contra Supabase Auth y panel `/dashboard` servido con
  la sesión SSR (HTTP 200 con datos reales vía RLS).
- [x] Autenticación configurada con `supabase/config.toml` + `supabase config push`:
  `enable_signup = false`, `minimum_password_length = 8` y
  `additional_redirect_urls` con `/auth/callback` (localhost y 127.0.0.1). Verificado:
  `GET /auth/v1/settings` devuelve `disable_signup: true` y un signup anónimo responde
  `422`.
- [x] Rutas verificadas: `/`, `/login`, `/forgot-password` responden 200; `/dashboard` y
  `/dashboard/members` redirigen a `/login` sin sesión.
- [ ] **Única tarea manual pendiente:** configurar un servidor SMTP en
  **Authentication → Emails** para que lleguen los correos de recuperación. El flujo
  `/forgot-password` → `/auth/callback?next=/reset-password` ya está implementado y
  probado en código, pero sin SMTP el correo no se entrega.

**Verificación final Etapa 2:** `npm run lint`, `npm run typecheck` y `npm run build`
terminan sin errores; migraciones remotas y locales alineadas (6 migraciones aplicadas).

**Criterios:** login real contra Supabase; rutas privadas redirigen a `/login`; RLS
verificada con usuarios admin y recepcionista; ningún secreto en el bundle cliente.

---

### ETAPA 3 — Layout del dashboard y módulos base ✅ completada

**Objetivo:** shell del panel + CRUD de miembros y membresías.

- [x] Shell `(dashboard)` con Sidebar fija en escritorio y `Sheet` en móvil, header con
  usuario/rol y cierre de sesión (`UserMenu`); navegación filtrada por rol. Los módulos
  aún no implementados aparecen deshabilitados con la etapa en la que llegan (no hay
  enlaces muertos).
- [x] `Toaster` (sonner) global; se retiró el header de la Etapa 2 en favor del shell.
- [x] Dashboard con indicadores reales calculados en la zona horaria del gimnasio:
  miembros, activos, membresías vencidas, próximas a vencer (7 días), ingresos del mes
  y del día (solo pagos `paid`), clases programadas de hoy y accesos registrados hoy.
- [x] Gráficos Recharts: evolución de miembros (últimos 6 meses) e ingresos mensuales;
  distribución de membresías vigentes. Estados vacíos cuando no hay datos.
- [x] Actividad reciente: últimos miembros, próximos vencimientos, últimos pagos y
  últimos accesos.
- [x] Miembros: listado paginado en servidor (10 por página) con búsqueda por
  nombre/CI/teléfono y filtros por estado y plan; ordenamiento por columna con TanStack
  Table v9 (`createColumnHelper.columns`), alta y edición en Dialog con RHF + Zod,
  activar/desactivar con AlertDialog. La CI se guarda como texto y el error `23505`
  se muestra en el campo.
- [x] Perfil del miembro con datos, membresía actual (validada por fechas), historial
  de membresías, pagos, accesos y reservas.
- [x] Membresías: tarjetas con precio en Bs, duración, beneficios, estado, miembros
  asociados y vigentes; alta/edición (solo admin), activar/desactivar y eliminación
  con confirmación. El borrado con relaciones se bloquea (`23503`) y la UI sugiere
  desactivar el plan.
- [x] Reglas: CI obligatorio/único; un plan inactivo no se podrá asignar en la Etapa 5.
  Las mutaciones revalidan las rutas afectadas y respetan RLS.

- [x] Render por request en todo el panel (`export const instant = false` +
  `await connection()` como primera operación de cada layout/ruta), de modo que la
  validación de sesión de Supabase Auth nunca se evalúe durante el prerender estático
  (error `blocking-prerender-current-time` de `Date.now()`).

**Verificación final Etapa 3:** `npm run lint`, `npm run typecheck` y `npm run build`
sin errores. Con sesión real: `/dashboard`, `/dashboard/members`,
`/dashboard/members/[id]`, `/dashboard/memberships` y filtros responden `200`; sin
sesión `/dashboard` redirige a `/login` (`307`). CRUD real contra Supabase verificado
(plan crear/editar/desactivar, miembro crear/editar, guard `23503` al borrar un plan
con suscripción y limpieza de datos de prueba).

**Criterios:** CRUD funcional contra Supabase, validaciones Zod, toasts y AlertDialog,
estados de carga (Skeleton) y vacíos.

---

### ETAPA 4 — Clases y reservas ✅ completada

**Objetivo:** módulo de clases y reservas con calendario, sesiones transaccionales y
control de cupos bajo concurrencia.

- [x] Migración `20261123195003_class_session_rpcs.sql`: FK
  `class_sessions.class_id` a `RESTRICT`, `save_class_session` y
  `set_class_session_status` (`SECURITY DEFINER`, `search_path = ''`), y
  `REVOKE INSERT/UPDATE/DELETE` de `class_sessions` para `authenticated`.
- [x] Migración `20261124021957_booking_rpcs.sql`: `book_class_session` (bloqueo de
  la sesión con `FOR UPDATE` antes de contar), `cancel_booking`,
  `set_booking_attendance` y `REVOKE INSERT/UPDATE/DELETE` de `bookings`.
- [x] Catálogo de clases: crear, editar, activar/desactivar y eliminar solo sin
  sesiones (FK `RESTRICT` + guardia en servidor), con tarjetas y estados reales.
- [x] Programación de sesiones: fecha, hora y capacidad; validaciones de pasado,
  horario de apertura/cierre, franja duplicada y capacidad por debajo de las
  reservas. Cancelar arrastra las reservas vivas y completar exige fecha de hoy o
  pasada.
- [x] Calendario FullCalendar v7 en `/dashboard/classes` con vistas mes/semana/día,
  locale `es`, color por estado y ocupación, y detalle de sesión con participantes
  y acciones. Endpoint `/api/class-sessions` autenticado y limitado a 62 días.
- [x] Reservas: búsqueda de miembro por nombre/CI, validación de miembro activo y
  membresía vigente con plan activo, reactivación de reservas canceladas y rechazo
  de duplicados. Asistencia y cancelación desde el detalle y desde el listado.
- [x] `/dashboard/bookings`: filtros por miembro, clase, estado y rango de fechas,
  paginación de 15, acciones con `AlertDialog` y toasts.
- [x] Navegación real en el sidebar para ambos roles, skeletons de carga y estados
  vacíos.
- [x] Script `npm run check-booking-concurrency` y sección “Clases y reservas” en
  `README.md`.

**Verificación final Etapa 4:**

- `npm run lint`, `npm run typecheck` y `npm run build` sin errores; `/dashboard/classes`
  y `/dashboard/bookings` figuran como rutas dinámicas.
- Contratos SQL comprobados por SQL/PostgREST: rechazos de negocio como `outcome`
  estable (incluidos `capacity_full`, `already_booked`, `membership_invalid`,
  `session_in_past`, `outside_opening_hours`, `slot_taken`,
  `capacity_below_bookings`), escrituras directas rechazadas con `42501` y RPC sin
  sesión con `401 insufficient_privilege`.
- `/api/class-sessions` responde `401` sin sesión autenticada.
- Prueba de concurrencia real con 10 contendientes sobre una sesión de capacidad 1:
  `1 booked`, `9 capacity_full`, 1 reserva viva en la base y datos de prueba
  eliminados.

**Criterios:** no se excede la capacidad ni se duplican reservas bajo concurrencia;
la UI refleja cupos reales.

---

### ETAPA 5 — Pagos manuales y renovaciones ✅ completada

**Objetivo:** registro manual de pagos, confirmación transaccional y renovación de
membresías encadenando períodos, con comprobante imprimible.

- [x] Migración `20261127120000_payment_schema_and_rpcs.sql`: `receipt_number`,
  `paid_at`, restricciones e índices; helpers `gym_today`, `expire_stale_memberships`
  y `next_membership_start`; `register_payment` y `confirm_payment_and_renew`
  (`SECURITY DEFINER`, `search_path = ''`), con `EXECUTE` solo para `authenticated`
  y `REVOKE INSERT/UPDATE/DELETE` de `payments` y `member_memberships`.
- [x] Migración `20261127130000_payment_management_rpcs.sql`:
  `update_pending_payment`, `set_paid_payment_notes` (solo admin) y
  `delete_pending_payment` (solo admin, elimina la suscripción pendiente asociada).
- [x] `/dashboard/payments`: tarjetas de ingresos del día, del mes y pendientes por
  cobrar; búsqueda por miembro/CI y filtros por estado, método y fechas; paginación
  de 15 y totales calculados en el servidor sobre pagos confirmados.
- [x] Alta y edición de pagos con diálogo validado (Zod + React Hook Form), montos en
  Bs, fecha máxima hoy según la zona del gimnasio y confirmación con `AlertDialog`.
- [x] Confirmación de pendientes con resumen del período real devuelto por la RPC;
  notas editables solo por admin en pagos confirmados; borrado de pendientes solo
  por admin.
- [x] Comprobante imprimible `/print/payments/[id]` (A4, sin sidebar, marca de agua
  si está pendiente) enlazado desde el listado y desde el perfil del miembro, que
  además abre el diálogo con el miembro preseleccionado.
- [x] Script `npm run verify:payments` y sección “Pagos manuales y renovaciones” en
  `README.md`.

**Verificación final Etapa 5:**

- `npm run lint`, `npm run typecheck` y `npm run build` sin errores;
  `/dashboard/payments` y `/print/payments/[id]` figuran como rutas dinámicas.
- `npm run verify:payments`: 55 PASS · 0 FAIL · 0 SKIP con cuentas reales de admin y
  recepcionista. Cubre alta pagada/pendiente, rechazo de reserva con pendiente,
  confirmación, doble confirmación, 5 confirmaciones simultáneas (1 `confirmed` y 4
  `already_paid`, una sola suscripción), encadenado tras membresía vigente y vencida,
  rechazos de negocio, inmutabilidad de pagos confirmados, borrado de pendientes,
  escrituras directas rechazadas con `42501`, permisos del recepcionista, datos del
  comprobante, filtros y suma de confirmados.
- `/print/payments/[id]` redirige a `/login` (`307`) sin sesión.

**Criterios:** un pago pendiente nunca habilita acceso; una confirmación no genera dos
renovaciones.

---

### ETAPA 6 — Control de acceso por dictado de CI ✅ completada

**Specs:** `specs/03-control-de-acceso.md` (verificación por CI) y
`specs/04-un-ingreso-permitido-por-dia.md` (límite de un ingreso diario).

**Objetivo:** identificar al miembro por dictado o tecleo de su CI, autorizar o denegar
el ingreso en el servidor y dejar registro de cada intento (salvo el duplicado diario,
ver excepción de la SPEC 04).

- [x] Migración `20261130120000_access_control.sql`: contrato de `access_logs`
  (motivo obligatorio, catálogo cerrado y coherencia con la decisión), índices por
  dígitos del CI y por método/fecha, `gym_day_bounds`, y `verify_access`
  (`SECURITY DEFINER`, `search_path = ''`) con `EXECUTE` solo para `authenticated`.
- [x] `verify_access(p_ci, p_method)` normaliza el CI, exige rol `admin` o
  `receptionist`, evalúa identidad, estado del miembro, suscripción y plan con la
  zona horaria del gimnasio, registra el intento en la misma transacción y devuelve
  una respuesta sin el CI completo.
- [x] `access_logs` sin columna de CI y sin `INSERT`/`UPDATE`/`DELETE` para
  `authenticated`; un CI inválido deja `member_id` nulo y no guarda el número.
- [x] Pantalla de recepción a pantalla completa: reloj del gimnasio, botón grande de
  micrófono, campo CI editable, botón verificar y teclado manual de respaldo.
- [x] Hook `useSpeechRecognition` (Web Speech API, `es-BO` → fallback `es-ES`) con
  detección de soporte y manejo de permisos/errores; el dictado solo llena el campo.
- [x] Parser de números dictados en español (unidades, decenas, centenas, «mil») a
  dígitos, solo cuando la interpretación es inequívoca.
- [x] Pantalla de resultado permitido/denegado con motivos exactos, datos mínimos,
  cuenta atrás de 8 s, cierre con «Nuevo ingreso» o Esc y foco de vuelta en el campo.
- [x] Historial en `/dashboard/access-history`: tabla paginada de 20 intentos,
  filtros por fecha, resultado, método y texto, contadores del día en la zona horaria
  del gimnasio y CI siempre enmascarado.
- [x] Enlaces reales en el sidebar para «Control de acceso» e «Historial de accesos»,
  disponibles para ambos roles.
- [x] Interfaz `AccessGate` desacoplada para hardware futuro, sin simular aperturas.
- [x] Script `npm run verify:access` y sección «Control de acceso» en `README.md`.
- [x] **SPEC 04** — Migración `20261201120000_single_daily_access.sql`: catálogo con
  `already_checked_in`, índice parcial `access_logs_member_allowed_checked_at_idx` y
  `verify_access` con `first_checked_at`, bloqueo `for update` del miembro y duplicado
  devuelto sin insertar fila.
- [x] **SPEC 04** — Un solo `allowed` por miembro y día del gimnasio. El segundo intento
  devuelve `denied`/`already_checked_in` con `log_id = null` y la hora del primer
  ingreso; la membresía gana sobre el duplicado; los intentos denegados no consumen el
  cupo; dos verificaciones simultáneas dejan una sola fila.
- [x] **SPEC 04** — Pantalla de duplicado en rojo con «El miembro ya se registró hoy» y
  «Primer ingreso hoy: HH:MM:SS», y nuevos casos A43–A57/U12 en `verify:access`.

**Verificación final Etapa 6:**

- `npm run check:spoken-ci`: 20 casos del parser en verde.
- `npm run verify:access -- --base-url http://localhost:3000`:
  42 PASS · 0 FAIL · 0 SKIP · 11 MANUAL. Cubre el contrato de la RPC, la precedencia
  de motivos, el enmascarado, el registro de cada intento, la concurrencia,
  la inmutabilidad de membresías/pagos, las escrituras directas rechazadas con
  `42501`, los permisos de anon, recepcionista y cuentas sin perfil, `gym_day_bounds`,
  las consultas del historial y la redirección de ambas rutas a `/login` (`307`).
- `npm run lint`, `npm run typecheck` y `npm run build` sin errores;
  `/dashboard/access-control` y `/dashboard/access-history` figuran como rutas
  dinámicas.

**Criterios:** el cliente no puede alterar la decisión; todos los intentos quedan
registrados salvo el duplicado diario, que la SPEC 04 decidió no auditar; el flujo
funciona sin reconocimiento de voz.

> **Excepción de la SPEC 04:** el segundo intento del día no se inserta en
> `access_logs`. Se aparta de `AGENTS.md` §13 y de la SPEC 03 con aprobación humana;
> el historial y los contadores de denegados no incluyen duplicados. El motivo
> `already_checked_in` permanece en `access_logs_reason_check` para una spec futura.

---

### ETAPA 7 — Reportes, configuración y gestión de usuarios

**Specs:** `specs/05-reportes-y-exportacion-csv.md` (reportes y CSV). La configuración
del gimnasio (SPEC 06) y la gestión de usuarios (SPEC 07) siguen pendientes de especificar.

- Módulo de reportes: 11 reportes del contrato, filtros por rango de fechas, tablas +
  gráficos y exportación CSV vía Route Handler (con verificación de sesión/rol).
- Ranking de miembros con más asistencias y estadísticas históricas de accesos,
  calculados sobre `access_logs`.
- Configuración del gimnasio (nombre, dirección, teléfono, email, timezone, horarios),
  editable solo por admin.
- Gestión de usuarios (admin): crear recepcionista, cambiar rol, activar/desactivar.

- [x] **SPEC 05** — Migración `20261202120000_report_indexes.sql` con índices para
  `members.created_at`, `member_memberships.created_at` y `bookings.class_session_id`
  (incluye reservas canceladas).
- [x] **SPEC 05** — `/dashboard/reports` solo para admin, con selector de los 11
  reportes, rango compartido `?from=&to=`, métricas, tabla de 100 filas, gráficos y
  ranking top 10; rango por defecto de 30 días y máximo de 366.
- [x] **SPEC 05** — Servicio `src/services/reports.ts` con consultas paginadas y tope de
  20.000 filas, agregadores puros en `src/lib/reports/aggregate.ts` y serializador CSV
  en `src/lib/reports/csv.ts`; `timestamptz` filtrados con `gym_day_bounds` y CI
  enmascarado en los reportes 10 y 11.
- [x] **SPEC 05** — Route Handler `/api/reports/[report]/export` con sesión y rol
  `admin` (`401`/`403`/`400`), CSV UTF-8 con BOM, `;`, coma decimal, citado y
  anti-fórmulas; tope de 20.000 filas.
- [x] **SPEC 05** — Enlace «Reportes» en el sidebar solo para admin y sección
  «Reportes y exportación CSV» en `README.md`.
- [x] **SPEC 05** — Script `npm run verify:reports` con fixtures propios, comprobación
  de las 11 definiciones y del CSV, y limpieza verificada.

**Verificación SPEC 05:** `npm run verify:reports` → 36 PASS · 0 FAIL;
`npm run lint`, `npm run typecheck` y `npm run build` sin errores. Detalle en la
sección «Reportes y exportación CSV» de `README.md`.

**Criterios:** reportes calculados con datos reales; CSV correcto; configuración aplicada
a las validaciones de fecha.

---

### ETAPA 8 — Pruebas, endurecimiento y documentación

- Revisión completa de CRUD, permisos, RLS e IDOR.
- Pruebas manuales guiadas de cada flujo (incluye renovaciones y accesos).
- Responsive en móvil/tablet, accesibilidad básica (foco, labels, contraste).
- Optimización de consultas e índices; skeletons y estados de error.
- README final (instalación, migraciones, primer admin, scripts) y cierre del plan.

**Criterios:** todos los criterios de calidad del `AGENTS.md` §22 cumplidos, sin errores
de lint/TypeScript/build.

---

## 5. Modelo de datos (resumen)

| Tabla | Notas clave |
| --- | --- |
| `gym_users` | `id` = `auth.users.id`, rol `admin`/`receptionist` |
| `gym_config` | fila única, timezone `America/La_Paz`, horarios |
| `members` | `ci` texto único, `status` activo/inactivo |
| `memberships` | precio `numeric`, `duration_days`, `benefits[]`, `is_active` |
| `member_memberships` | historial; `status` active/pending/expired/cancelled |
| `payments` | métodos cash/transfer/pos, estados paid/pending |
| `classes` / `class_sessions` | sesiones con fecha, hora, capacidad y estado |
| `bookings` | único por (miembro, sesión), estados confirmed/cancelled/attended |
| `access_logs` | decisión, motivo, método, usuario; sin CI completo |

Reglas transversales: UUID PK, `created_at` timestamptz, FKs explícitas, `CHECK` en
estados, montos `numeric` no negativos, índices en búsquedas frecuentes.

---

## 6. Convenciones de código

- TypeScript estricto, sin `any`; tipos de dominio en `src/types`.
- Validaciones Zod compartidas entre formulario y Server Action.
- Servicios de datos en `src/services` con `import "server-only"` cuando aplique.
- Errores de Server Action con forma `{ success: false, message, fieldErrors? }`.
- Montos en Bs: formateador único (`Intl.NumberFormat("es-BO")`).
- Fechas: helpers con timezone del gimnasio; nunca `new Date()` suelto para reglas de negocio.
- Componentes: `PascalCase`, archivos `kebab-case` en `components/`.

---

## 7. Comandos de verificación

```bash
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm run build       # build de producción
```

---

## 8. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Concurrencia en cupos y renovaciones | RPC transaccionales con locks y constraints únicos |
| Web Speech API no disponible (Firefox/Safari) | Fallback a ingreso manual siempre visible |
| Confusión de fechas por timezone | Cálculos con `gym_config.timezone` en el servidor |
| Escalada de privilegios | Verificación de rol en servidor + RLS, no solo UI |
| Datos de ejemplo persistentes | Seed solo de planes/config, nunca datos de producción ficticios |
