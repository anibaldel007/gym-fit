# Fit IA

Sistema de administración y control de acceso para gimnasios: miembros, membresías,
clases, reservas, pagos manuales, reportes y verificación de ingreso por dictado de
Cédula de Identidad.

> Estado actual: **Etapa 3 completa y verificada** (shell del panel, dashboard con
> estadísticas reales, CRUD de miembros y de planes de membresía). Login real, RLS,
> roles y rutas protegidas ya probados contra el proyecto Supabase. La única tarea
> manual pendiente es configurar un servidor SMTP propio para que lleguen los correos
> de recuperación de contraseña. Las clases, reservas, pagos, control de acceso y
> reportes llegan en las etapas 4–7. Ver
> [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md).

---

## Stack

- **Next.js 16** (App Router, Server Components, Server Actions, Route Handlers)
- **React 19** + **TypeScript** estricto
- **Tailwind CSS 4** + **shadcn/ui** (Radix UI) + **Lucide**
- **Plus Jakarta Sans** (`next/font`)
- **Supabase** (PostgreSQL, Auth, RLS) + **@supabase/ssr**
- **Zod** + **React Hook Form**, **TanStack Table** (v9) y **Recharts**; **FullCalendar**
  se incorpora en la Etapa 4.

## Requisitos

- Node.js 20.12+ (probado con Node 25)
- npm 10+
- Un proyecto de Supabase

## Instalación

```bash
npm install
cp .env.example .env.local   # completar credenciales de Supabase
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase (cliente y servidor) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave pública actual de Supabase, protegida por RLS |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Alternativa heredada si el proyecto aún usa anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Solo servidor**: script del primer administrador |
| `NEXT_PUBLIC_SITE_URL` | URL pública usada en el correo de recuperación de contraseña |
| `VERIFY_ADMIN_EMAIL` / `VERIFY_ADMIN_PASSWORD` | Opcional: cuenta real para los scripts `verify:*` |
| `VERIFY_RECEPTIONIST_EMAIL` / `VERIFY_RECEPTIONIST_PASSWORD` | Opcional: cuenta de recepción para los scripts `verify:*` |

Se requiere **una** de las dos claves públicas (`PUBLISHABLE_KEY` o `ANON_KEY`).
`.env*` está ignorado por Git (excepto `.env.example`). Nunca expongas
`SUPABASE_SERVICE_ROLE_KEY` en componentes cliente ni en variables `NEXT_PUBLIC_*`.

## Configuración de Supabase

1. Crea un proyecto en <https://supabase.com>.
2. Copia `Project URL` y la clave pública en `.env.local`.
3. Aplica las migraciones de `supabase/migrations`. Con la CLI de Supabase:

   ```bash
   supabase init                 # solo la primera vez en el repo
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   También puedes ejecutar el SQL en el editor del dashboard, en orden.
4. Verifica que **RLS esté activo** en las 10 tablas. Las políticas se crean en la
   migración `initial_schema` y no deben desactivarse.
5. Configura la autenticación con la CLI. El repo versiona `supabase/config.toml`, que
   refleja la configuración real del proyecto:

   ```bash
   supabase config pull --remote <project-ref>   # trae la configuración remota
   supabase config diff --remote <project-ref>   # revisa solo los cambios propios
   supabase config push --remote <project-ref>   # aplica auth, API, storage, etc.
   ```

   `config.toml` ya declara:
   - `site_url = "http://localhost:3000"`;
   - `additional_redirect_urls = ["http://localhost:3000/auth/callback", "http://127.0.0.1:3000/auth/callback"]`;
   - `enable_signup = false` (sin registro público);
   - `minimum_password_length = 8`.

   El archivo **no** contiene secretos: la `service_role` y las credenciales SMTP viven
   en `.env.local` o en el dashboard de Supabase.
6. El registro público está deshabilitado en el proyecto (`disable_signup: true`): un
   `POST /auth/v1/signup` devuelve `422`. Las cuentas se crean con el script del
   administrador o desde el panel. Además, la base de datos solo crea perfiles cuando
   `app_metadata.role` viene del servidor, por lo que un signup anónimo queda sin acceso.
7. **Pendiente manual:** configura un servidor SMTP en **Authentication → Emails** para
   que lleguen los correos de recuperación de contraseña. El proveedor por defecto tiene
   límites muy estrictos; la aplicación funciona sin él, pero `/forgot-password` no
   entregará el correo hasta configurarlo.

### Crear usuarios del staff

El registro público está deshabilitado a nivel de producto: los usuarios se crean
desde el servidor. El script usa la clave `service_role` **únicamente en tu máquina**:

```bash
# 1) Agrega SUPABASE_SERVICE_ROLE_KEY a .env.local (Settings → API → service_role)
# 2) Ejecuta el script; la contraseña se solicita de forma oculta
npm run create-admin                                   # primer administrador
npm run create-user -- --role receptionist             # recepcionista
```

También acepta argumentos:

```bash
npm run create-admin -- --email admin@fitia.bo --name "Admin Fit IA"
npm run create-user -- --role receptionist --email recepcion@fitia.bo --name "Recepción"
```

El script:

- crea el usuario en Supabase Auth con `email_confirm: true`;
- asigna `role: "admin"` o `role: "receptionist"` en `app_metadata` y lo guarda en
  `gym_users` con un `upsert` idempotente (el alta por Admin API no incluye
  `app_metadata` en el `INSERT` que dispara `handle_new_user`, así que no se
  depende del trigger);
- si el correo ya existe, actualiza la contraseña y el rol.

Para ejecutarlo sin interacción puedes definir `STAFF_EMAIL`, `STAFF_NAME` y
`STAFF_PASSWORD` en `.env.local`; elimina `STAFF_PASSWORD` después de crear la cuenta.

> Guarda la contraseña temporal fuera del repositorio y cámbiala en el primer ingreso.
> El script nunca escribe credenciales en el código ni en Git.

La administración de usuarios desde `/dashboard/users` llegará en la Etapa 7. Nunca se
permite que un usuario elija su propio rol.

## Roles y seguridad

- **Administrador**: acceso completo (incluye usuarios y configuración).
- **Recepcionista**: miembros, consultas de membresías/clases/reservas, pagos
  manuales, control de acceso e historial de ingresos.

Medidas implementadas en las etapas 2 y 3:

- RLS en todas las tablas con helpers `current_gym_role()`, `is_admin()` e
  `is_staff()` (`SECURITY DEFINER`, `search_path = ''`, sin acceso `anon`).
- El rol se lee de `app_metadata` (solo escribible con `service_role`), nunca de
  `user_metadata`.
- Proxy de Next.js (`src/proxy.ts`) refresca la sesión y aplica redirecciones
  optimistas; la autorización real se repite en el layout del panel y en RLS.
- Sesión verificada con `auth.getClaims()`, no con datos del navegador.
- Recuperación de contraseña con enlace de un solo uso vía `/auth/callback`.
- `access_logs` no almacena el número completo de CI.
- Cada Server Action revalida la sesión y los permisos en el servidor: las
  mutaciones de miembros requieren rol de staff y las de membresías, `admin`;
  los errores de RLS/FK se traducen a mensajes claros sin exponer detalles.
- Los cambios de estado y borrados se confirman con `AlertDialog`; la interfaz
  nunca llama a `alert()` ni `confirm()`.
- Todo el panel se renderiza por request (`export const instant = false` +
  `await connection()` en cada layout y página): la validación de sesión de
  Supabase Auth no se evalúa durante el prerender estático de Next.js 16
  (Cache Components).

## Clases y reservas

Implementado en la Etapa 4 (ver `specs/01-clases-y-reservas.md`).

- `/dashboard/classes` — pestañas **Calendario** y **Clases**. El calendario
  (FullCalendar v7, locale `es`) ofrece vistas de mes, semana y día, colorea las
  sesiones por estado y ocupación y abre el detalle al hacer clic en un evento.
  El detalle muestra cupos reales, participantes y acciones de reserva, asistencia,
  edición, cancelación y cierre de la sesión.
- `/dashboard/bookings` — listado paginado (15 por página) con búsqueda por miembro
  y filtros por clase, estado y rango de fechas. Sin fechas se muestran las sesiones
  de hoy y los próximos 29 días.
- El administrador crea y edita el catálogo de clases y programa sesiones; ambos
  roles (admin y recepcionista) consultan, reservan, cancelan y marcan asistencia.

### Reglas de negocio

- Solo se reserva en sesiones `scheduled` de clases activas que aún no han
  comenzado, con una suscripción `active`, plan `is_active` y fecha actual dentro
  de `start_date`/`end_date` (zona horaria de `gym_config`).
- El cupo ocupado es la cantidad de reservas con estado distinto de `cancelled`.
  Cancelar una reserva libera el cupo y volver a reservar reactiva la misma fila
  (el `UNIQUE (member_id, class_session_id)` impide duplicados).
- Una sesión `scheduled` se puede editar; `cancelled` y `completed` son terminales.
  La capacidad no puede quedar por debajo de las reservas ocupadas.
- Cancelar una sesión cancela en cascada sus reservas confirmadas o con asistencia
  y devuelve cuántas se cancelaron. Completar solo se permite en sesiones de hoy o
  pasadas.
- La asistencia (`confirmed → attended`) solo se marca en sesiones de hoy o pasadas
  y solo se revierte el mismo día de la sesión.

### Escrituras protegidas

Todas las escrituras de `class_sessions` y `bookings` pasan por funciones
`SECURITY DEFINER` (`save_class_session`, `set_class_session_status`,
`book_class_session`, `cancel_booking`, `set_booking_attendance`). El rol
`authenticated` conserva solo `SELECT`: un `INSERT`/`UPDATE`/`DELETE` directo por
PostgREST se rechaza aunque la cuenta sea administradora. Sin rol `admin` o
`receptionist`, las funciones lanzan `insufficient_privilege` (`42501`).

### Verificar la concurrencia de reservas

El script `npm run check-booking-concurrency` crea una sesión de capacidad 1, un
plan y N miembros con membresía vigente, inicia sesión con una cuenta real y lanza
N llamadas simultáneas a `book_class_session`. Debe devolver exactamente 1 `booked`
y N-1 `capacity_full`. Al terminar elimina los datos de prueba.

```bash
CONCURRENCY_EMAIL=admin@fitia.bo \
CONCURRENCY_PASSWORD='tu-contraseña' \
  npm run check-booking-concurrency -- --contenders 10
```

- `--contenders <2–50>`: número de peticiones simultáneas (8 por defecto).
- `--keep`: conserva los datos de prueba e imprime sus ids para inspeccionarlos.
- Requiere `SUPABASE_SERVICE_ROLE_KEY` únicamente para preparar y limpiar los datos;
  el RPC se ejecuta con el token del usuario que inicia sesión.
- Si el script falla antes de limpiar, revisa los ids impresos y elimina las filas
  `Prueba concurrencia …` / `Plan concurrencia …` antes de repetirlo.

### Verificar los criterios de la spec de clases y reservas

`npm run verify:classes-bookings` ejercita contra la base real los criterios que no
se pueden comprobar leyendo el código: contrato de las RPC, cupos, membresías,
asistencia, cancelaciones, filtros del listado y rechazo de escrituras directas.
Crea sus propios fixtures y los elimina al terminar.

```bash
VERIFY_ADMIN_EMAIL=admin@fitia.bo \
VERIFY_ADMIN_PASSWORD='tu-contraseña' \
  npm run verify:classes-bookings
```

- `VERIFY_RECEPTIONIST_EMAIL` / `VERIFY_RECEPTIONIST_PASSWORD` (opcional): comprueba
  que un recepcionista recibe `insufficient_privilege` al programar o cancelar
  sesiones y que sí puede registrar reservas.
- `--base-url http://localhost:3000`: comprueba que `/api/class-sessions` responde
  `401` sin sesión. Si el servidor no está levantado, ese criterio se marca omitido.
- `--keep`: conserva los datos de prueba e imprime sus ids.
- Requiere `SUPABASE_SERVICE_ROLE_KEY` solo para crear y limpiar los fixtures; las
  RPC se ejecutan con el token del usuario real.
- Los criterios de interfaz (pestañas, calendario, clic en un evento) se listan como
  `MANUAL`: el script no abre un navegador.

La migración `20261127103000_harden_anon_execute_and_truncate.sql` revoca `EXECUTE`
de `anon` sobre las RPC y `TRUNCATE` de `authenticated` sobre las tablas. El script
marca el criterio `H1` como fallo mientras esa migración no esté aplicada.

## Pagos manuales y renovaciones

Implementado en la Etapa 5 (ver `specs/02-pagos-manuales-y-renovaciones.md`).

- `/dashboard/payments` — listado paginado (15 por página) con búsqueda por miembro
  o CI y filtros por estado, método y rango de fechas. Las tarjetas muestran los
  ingresos del día, los del mes, lo pendiente por cobrar y la cantidad de pagos del
  filtro; los totales se calculan en el servidor y solo suman pagos confirmados.
- Alta y edición de pagos en efectivo, transferencia bancaria y POS físico, con
  montos en bolivianos (Bs), concepto obligatorio y fecha máxima el día de hoy según
  la zona horaria del gimnasio.
- Confirmar un pendiente muestra el período que se activará antes de ejecutar la
  RPC. Las notas de un pago confirmado solo las edita el administrador y solo el
  administrador puede eliminar un pendiente (junto con su suscripción pendiente).
- `/print/payments/[id]` — comprobante imprimible en A4 y sin sidebar, con número
  correlativo, datos del gimnasio, miembro, plan, período, método y usuario que
  registró el pago. Lleva marca de agua cuando el pago sigue pendiente.
- El perfil del miembro abre el diálogo con el miembro preseleccionado y enlaza el
  comprobante desde el historial de pagos.

### Reglas de negocio

- Un pago `paid` crea en la misma transacción la suscripción `active`, con `paid_at`
  y `receipt_number` asignados.
- Un pago `pending` deja la suscripción en `pending`: no habilita reservas ni el
  control de acceso. Solo `confirm_payment_and_renew` la activa.
- Confirmar el mismo pago dos veces —incluso en paralelo— devuelve `already_paid` y
  no crea ni modifica suscripciones.
- Si el miembro tiene una membresía vigente, la nueva empieza el día siguiente a su
  `end_date`; si ya venció, empieza hoy en la zona horaria del gimnasio. En ambos
  casos `end_date = start_date + duration_days` y el historial previo se conserva.
- Se rechazan fechas futuras, miembros inactivos, planes desactivados y conceptos
  vacíos. Un plan desactivado después del alta tampoco se puede confirmar.

### Escrituras protegidas

`register_payment`, `confirm_payment_and_renew`, `update_pending_payment`,
`set_paid_payment_notes` y `delete_pending_payment` son `SECURITY DEFINER` con
`EXECUTE` solo para `authenticated` y exigen rol `admin` o `receptionist`. El rol
`authenticated` perdió `INSERT`/`UPDATE`/`DELETE` directo sobre `payments` y
`member_memberships`: cualquier intento por PostgREST devuelve `42501`. Editar las
notas de un pago confirmado y eliminar pendientes están reservados al administrador.

### Verificar los criterios de la spec de pagos

`npm run verify:payments` ejercita contra la base real el contrato de las RPC, la
transaccionalidad del alta, la idempotencia bajo concurrencia, el encadenado de
períodos, los rechazos de negocio, las escrituras directas y los permisos del
recepcionista. Crea sus propios fixtures y los elimina al terminar.

```bash
VERIFY_ADMIN_EMAIL=admin@fitia.bo \
VERIFY_ADMIN_PASSWORD='tu-contraseña' \
VERIFY_RECEPTIONIST_EMAIL=recepcion@fitia.bo \
VERIFY_RECEPTIONIST_PASSWORD='su-contraseña' \
  npm run verify:payments -- --base-url http://localhost:3000
```

- `VERIFY_RECEPTIONIST_EMAIL` / `VERIFY_RECEPTIONIST_PASSWORD`: comprueba
  que el recepcionista registra, edita y confirma pagos, pero recibe
  `insufficient_privilege` al eliminar pendientes o editar notas de confirmados.
  Sin estas variables los seis chequeos C14 se reportan como `SKIP`.
- `--base-url`: comprueba que `/print/payments/[id]` redirige a `/login` sin sesión.
  Si el servidor no está levantado, ese criterio se marca omitido.
- `--keep`: conserva los datos de prueba e imprime sus ids.
- Requiere `SUPABASE_SERVICE_ROLE_KEY` solo para crear y limpiar los fixtures; las
  RPC se ejecutan con el token del usuario real.
- Los criterios de interfaz (tarjetas, diálogo, comprobante impreso) se listan como
  `MANUAL`: el script no abre un navegador.

## Control de acceso

Implementado en la Etapa 6 (ver `specs/03-control-de-acceso.md` y
`specs/04-un-ingreso-permitido-por-dia.md`).

- `/dashboard/access-control` — pantalla de recepción con reloj en la zona horaria
  del gimnasio, botón grande de micrófono, campo de CI editable, teclado numérico
  manual y modo de pantalla completa. El dictado solo llena el campo: la
  verificación siempre es un acto explícito del recepcionista. No se guardan
  audios ni se usa biometría de voz.
- El parser de números dictados en español solo rellena el campo cuando la
  interpretación es única. Si el navegador no soporta Web Speech API, el flujo
  manual sigue completo. Puedes validar el parser con `npm run check:spoken-ci`.
- `/dashboard/access-history` — historial paginado (20 por página) con filtros por
  rango de fechas, resultado, método y texto (nombre o CI), contadores de hoy y
  estado vacío. Los horarios se muestran en la zona del gimnasio y el CI siempre
  aparece enmascarado.
- El resultado se muestra a pantalla completa en verde o rojo con el motivo exacto,
  los datos mínimos del miembro y una cuenta atrás de 8 segundos. Se puede cerrar
  con «Nuevo ingreso» o con Esc.
- Si el miembro ya ingresó hoy, el segundo intento se muestra en rojo con «ACCESO
  DENEGADO», el mensaje «El miembro ya se registró hoy», su nombre, el CI enmascarado
  y la hora del primer ingreso (`Primer ingreso hoy: HH:MM:SS`).

### Reglas de seguridad

`verify_access(p_ci, p_method)` es `SECURITY DEFINER` con `EXECUTE` solo para
`authenticated` y exige rol `admin` o `receptionist`. Normaliza el CI a dígitos,
evalúa identidad, estado del miembro, suscripción y plan con la zona horaria del
gimnasio, y registra el intento en `access_logs` dentro de la misma transacción.
La precedencia es identidad y membresía primero: `invalid_ci`, `ci_not_found`,
`member_inactive`, `membership_disabled`, `membership_pending`,
`membership_not_started`, `membership_expired`, `no_membership` y, solo cuando la
membresía autoriza el ingreso, `already_checked_in`.

- La respuesta nunca incluye el CI completo: solo los últimos 3 dígitos.
- `access_logs` no tiene columna de CI y `authenticated` perdió
  `INSERT`/`UPDATE`/`DELETE`: cualquier escritura directa devuelve `42501`.
- Un intento `invalid_ci` deja `member_id` nulo y no guarda el número.
- `verify_access` no modifica `member_memberships` ni `payments`; una suscripción
  vencida se reporta como tal sin normalizar su estado.
- Ni el admin ni el recepcionista pueden forzar un segundo ingreso: ambos reciben
  `already_checked_in` y no existe una acción de excepción.
- La interfaz `AccessGate` queda desacoplada para una futura integración con
  torniquetes, pero hoy no simula ninguna apertura física.

### Un ingreso permitido por miembro y día

- Un miembro puede tener un único `allowed` por día del gimnasio (de 00:00 a 23:59
  en `gym_config.timezone`). El segundo intento devuelve `denied`/`already_checked_in`
  con `log_id = null` y `first_checked_at` con la hora del primer ingreso.
- La membresía siempre gana sobre el duplicado: si está vencida, desactivada,
  pendiente o todavía no vigente, el motivo mostrado es el de la membresía.
- Solo un `allowed` consume el cupo diario. Un intento denegado no lo consume, así
  que el miembro puede corregir su situación y volver a intentar el mismo día.
- El día se calcula con `gym_day_bounds(v_today)`, la misma función que usa el
  historial. Un `allowed` de ayer no bloquea; uno exactamente en el inicio del día
  sí cuenta y uno en el inicio del día siguiente no cuenta para hoy.
- La fila del miembro se bloquea con `for update` durante la verificación: dos
  solicitudes simultáneas producen un `allowed`, un `already_checked_in` y una sola
  fila `allowed`. Los miembros distintos no se bloquean entre sí.
- Los `allowed` registrados antes del despliegue dentro del día actual sí bloquean
  el segundo intento; no se borra ningún dato histórico. Es el comportamiento
  esperado y el historial sigue siendo la fuente de verdad.
- El historial y los contadores no muestran el duplicado porque no se registra.

> **Excepción de auditoría (SPEC 04):** el segundo intento del día no se inserta en
> `access_logs`, a diferencia del resto de intentos. Se aparta del `AGENTS.md` §13 y
> de la SPEC 03 por decisión explícita aprobada en la SPEC 04. `already_checked_in`
> sigue en el catálogo de `access_logs_reason_check`, de modo que una spec futura
> puede empezar a registrarlo sin migrar el `CHECK`.

### Verificar los criterios de la spec de acceso

`npm run verify:access` ejercita contra la base real el contrato de la RPC, la
precedencia de motivos, el enmascarado, el registro de cada intento, el límite de un
ingreso permitido por miembro y día (duplicado sin fila, hora del primer ingreso,
precedencia de membresía, ingreso de ayer y límites del día), la concurrencia, la
inmutabilidad de membresías/pagos, las escrituras directas, los permisos de anon,
recepcionista y cuentas sin perfil, y las consultas del historial. Crea sus propios
fixtures y los elimina al terminar.

```bash
VERIFY_ADMIN_EMAIL=admin@fitia.bo \
VERIFY_ADMIN_PASSWORD='tu-contraseña' \
VERIFY_RECEPTIONIST_EMAIL=recepcion@fitia.bo \
VERIFY_RECEPTIONIST_PASSWORD='su-contraseña' \
  npm run verify:access -- --base-url http://localhost:3000
```

- `VERIFY_RECEPTIONIST_EMAIL` / `VERIFY_RECEPTIONIST_PASSWORD`: comprueba que el
  recepcionista puede verificar accesos, que el log guarda su `user_id` y que no
  puede escribir `access_logs` directamente ni forzar un segundo ingreso del día.
  Sin estas variables los chequeos A33–A35, A56 y A57 se reportan como `SKIP`.
- `--base-url`: comprueba que `/dashboard/access-control` y
  `/dashboard/access-history` redirigen a `/login` sin sesión. Si el servidor no
  está levantado, esos criterios se marcan omitidos.
- `--keep`: conserva los datos de prueba e imprime sus ids.
- Requiere `SUPABASE_SERVICE_ROLE_KEY` solo para crear y limpiar los fixtures y
  comprobar las restricciones de tabla; las RPC se ejecutan con el token del
  usuario real.
- Los criterios de interfaz (micrófono, resultado, historial, sidebar) y la
  validación del parser se listan como `MANUAL`: el script no abre un navegador.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run start` | Servidor de producción |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificación de tipos (`tsc --noEmit`) |
| `npm run create-admin` | Crea o promueve un administrador |
| `npm run create-user` | Crea o promueve un usuario (`--role admin\|receptionist`) |
| `npm run check-booking-concurrency` | Prueba de concurrencia del cupo de reservas |
| `npm run check:spoken-ci` | Valida el parser de números dictados en español |
| `npm run verify:classes-bookings` | Verificación end-to-end de clases y reservas |
| `npm run verify:payments` | Verificación end-to-end de pagos y renovaciones |
| `npm run verify:access` | Verificación end-to-end del control de acceso |

## Rutas

| Ruta | Acceso | Estado |
| --- | --- | --- |
| `/` | Pública | Landing |
| `/login` | Pública | Inicio de sesión real |
| `/forgot-password` | Pública | Solicitud de recuperación |
| `/reset-password` | Sesión de recuperación | Nueva contraseña |
| `/auth/callback` | Pública | Intercambio de código de Supabase |
| `/dashboard` | Admin y recepcionista | Panel con estadísticas reales |
| `/dashboard/members` | Admin y recepcionista | Listado, filtros y alta/edición |
| `/dashboard/members/[id]` | Admin y recepcionista | Perfil e historiales |
| `/dashboard/memberships` | Admin y recepcionista (solo admin edita) | Planes y conteos |
| `/dashboard/classes` | Admin y recepcionista (solo admin edita) | Calendario, catálogo y sesiones |
| `/dashboard/bookings` | Admin y recepcionista | Listado de reservas y acciones |
| `/dashboard/payments` | Admin y recepcionista (solo admin elimina y edita notas) | Pagos, filtros y confirmación |
| `/dashboard/access-control` | Admin y recepcionista | Recepción, dictado de CI y verificación |
| `/dashboard/access-history` | Admin y recepcionista | Historial de intentos y filtros |
| `/print/payments/[id]` | Admin y recepcionista | Comprobante imprimible |

## Estructura

```
src/
  app/
    (public)/           landing, login, forgot-password, reset-password
    (dashboard)/        panel privado
    auth/callback/      intercambio de sesión de Supabase
    api/                Route Handlers (CSV, voz, hardware)
  components/
    ui/                 shadcn/ui
    layout/             Brand, shell del panel, sidebar y menú de usuario
    landing/            secciones de la landing
    auth/               formularios de autenticación
    <dominio>/          componentes por módulo
  lib/
    supabase/           client.ts, server.ts, proxy.ts, env.ts
    auth/               sesión, estado de formularios, redirecciones
    validations/        esquemas Zod
    utils/              utilidades compartidas y formateadores
  services/             acceso a datos (solo servidor)
  actions/              Server Actions
  hooks/                hooks de cliente
  types/                tipos de base de datos y dominio
supabase/
  migrations/           SQL versionado
  seed.sql              seed opcional (sin datos ficticios por defecto)
scripts/
  create-user.mjs       usuarios del staff, admin o recepcionista (service_role, solo servidor)
  check-booking-concurrency.mjs  prueba de concurrencia del cupo
  verify-classes-bookings.mjs    verificación end-to-end de clases y reservas
  verify-payments.mjs            verificación end-to-end de pagos y renovaciones
  verify-access.mjs              verificación end-to-end del control de acceso
  check-spoken-ci.mjs            casos del parser de dictado de CI
```

## Documentación

- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — etapas, arquitectura y criterios.
- [`AGENTS.md`](./AGENTS.md) — especificación funcional completa.
