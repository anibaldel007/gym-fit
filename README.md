# Fit IA

Sistema de administración y control de acceso para gimnasios: miembros, membresías,
clases, reservas, pagos manuales, reportes y verificación de ingreso por dictado de
Cédula de Identidad.

> Estado documentado: **Etapas 1–3 implementadas y clases/reservas desarrolladas en la Etapa 4**.
> El dashboard, autenticación, RLS, roles, rutas protegidas, CRUD de miembros y planes,
> clases y reservas están descritos como implementados en este README. Los scripts de
> verificación de clases y reservas están disponibles más abajo. La configuración SMTP
> propio sigue pendiente para entregar correos reales de recuperación de contraseña.
> Pagos, renovaciones, control de acceso, historial de accesos y configuración
> completa forman parte del trabajo pendiente de las etapas siguientes. Los reportes
> y la exportación CSV están implementados y se documentan más abajo. Ver
> [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) y [`docs/REQUIREMENTS.md`](./docs/REQUIREMENTS.md).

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

### Crear el primer administrador

El registro público está deshabilitado a nivel de producto: los usuarios se crean
desde el servidor. El primer administrador se crea con un script que usa la clave
`service_role` **únicamente en tu máquina**:

```bash
# 1) Agrega SUPABASE_SERVICE_ROLE_KEY a .env.local (Settings → API → service_role)
# 2) Ejecuta el script; la contraseña se solicita de forma oculta
npm run create-admin
```

También acepta argumentos:

```bash
npm run create-admin -- --email admin@fitia.bo --name "Admin Fit IA"
```

El script:

- crea el usuario en Supabase Auth con `email_confirm: true`;
- asigna `role: "admin"` en `app_metadata`, que el trigger `handle_new_user`
  copia a `gym_users`;
- si el correo ya existe, actualiza la contraseña y promueve el rol a `admin`.

Para ejecutarlo sin interacción puedes definir `ADMIN_EMAIL`, `ADMIN_NAME` y
`ADMIN_PASSWORD` en `.env.local`; elimina `ADMIN_PASSWORD` después de crear la cuenta.

> Guarda la contraseña temporal fuera del repositorio y cámbiala en el primer ingreso.
> El script nunca escribe credenciales en el código ni en Git.

Los recepcionistas se crearán desde `/dashboard/users` en la Etapa 7. Nunca se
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

## Reportes y exportación CSV

Implementado en la Etapa 7 (ver `specs/05-reportes-y-exportacion-csv.md`).

- `/dashboard/reports` — exclusivo para administradores. Un selector conserva el
  rango de fechas al cambiar de reporte y una barra de filtros aplica `from`/`to`.
- Cada reporte combina métricas resumidas, tabla de hasta 100 filas visibles y, si
  corresponde, gráfico de serie o distribución. Los reportes sin datos muestran un
  estado vacío propio.
- La tabla muestra el aviso «Mostrando 100 de N registros» cuando hay más filas; el
  CSV del mismo rango incluye todas las filas hasta el tope de 20.000.
- Los reportes 10 y 11 muestran el CI enmascarado, igual que el historial de accesos.

### Reportes disponibles

| # | Reporte (`?report=`) | Qué muestra |
| --- | --- | --- |
| 1 | Miembros registrados (`registered-members`) | Altas con `created_at` en el rango, con serie diaria o mensual. |
| 2 | Miembros activos (`active-members`) | Fotografía al día `to`: miembros `active` con suscripción `active` de un plan activo y fechas vigentes; distribución por plan. |
| 3 | Membresías vencidas (`expired-memberships`) | Suscripciones con `end_date` en el rango y ya pasadas, en estado `active` o `expired`; excluye `cancelled` y `pending`; distribución por plan. |
| 4 | Renovaciones (`renewals`) | Membresías creadas en el rango por un miembro con una membresía anterior; el alta inicial no cuenta. Serie temporal. |
| 5 | Ingresos económicos (`revenue`) | Solo pagos `paid` por `payment_date`: total en Bs, cantidad, ticket promedio y serie del monto. |
| 6 | Pagos por método (`payments-by-method`) | Pagos `paid` agrupados en efectivo, transferencia y POS, con cantidad, total y porcentaje; distribución por método. |
| 7 | Clases realizadas (`completed-classes`) | Sesiones marcadas `completed` por el staff, con reservas y asistencias. |
| 8 | Reservas (`bookings`) | Reservas cuya sesión pertenece al rango, en cualquier estado, con métricas por estado. |
| 9 | Asistencia a clases (`class-attendance`) | Sesiones no canceladas y ya ocurridas; tasa `attended / (attended + confirmed)` por clase. |
| 10 | Ingresos al gimnasio (`gym-entries`) | Un `allowed` por miembro y día: total, promedio diario, día con más ingresos, serie, ranking top 10 y detalle con CI enmascarado. |
| 11 | Intentos denegados (`denied-access`) | Todos los `denied` del rango: total, motivo más frecuente, miembros afectados, distribución por motivo y detalle con CI enmascarado. |

`already_checked_in` no aparece en el reporte 11 porque la SPEC 04 decidió no registrar
ese duplicado en `access_logs`.

### Rango de fechas

- Por defecto, `from = hoy - 29` y `to = hoy`, calculados en la zona horaria de
  `gym_config` (inicialmente `America/La_Paz`).
- Ambas fechas son inclusivas. Se exige `from <= to` y un máximo de 366 días.
- Las columnas `timestamptz` (`members.created_at` y `access_logs.checked_at`) usan
  `gym_day_bounds`, de modo que un cambio de zona horaria desplaza el inicio y el fin
  del día sin tocar código.
- Las series son diarias con 31 días o menos y mensuales con rangos mayores.
- Un rango inválido, invertido o mayor a 366 días muestra el error de validación y la
  página vuelve al rango por defecto sin ejecutar la consulta.

### Exportación CSV

- Ruta: `GET /api/reports/[report]/export?from=&to=`, con el mismo catálogo cerrado de
  reportes y el mismo esquema de validación que la página.
- Permisos: sin sesión responde `401`; sin perfil o con rol distinto de `admin`
  responde `403`; un slug desconocido o un rango inválido responde `400`.
- Formato: UTF-8 con BOM, fin de línea `\r\n`, separador `;`, encabezados en español,
  fechas `dd/mm/aaaa` y montos con coma decimal y sin símbolo.
- Las celdas con `;`, comillas o saltos de línea se exportan entre comillas dobles; un
  valor que empieza con `=`, `+`, `-`, `@`, tabulador o retorno se prefija con `'`
  para evitar inyección de fórmulas.
- Cabeceras: `Content-Type: text/csv; charset=utf-8`,
  `Content-Disposition: attachment; filename="reporte-<slug>-<from>_<to>.csv"` y
  `Cache-Control: no-store`.
- Tope de 20.000 filas de origen por exportación. Si se supera, el CSV responde `400`
  con el mensaje «Acota el rango de fechas: el reporte supera las 20.000 filas» y la
  página deshabilita el botón cuando conoce ese exceso.

La restricción de rol vive en la aplicación: la página y el Route Handler verifican
`admin` en el servidor. No se añadieron permisos ni políticas RLS nuevas; los reportes
solo leen tablas que el staff ya podía consultar.

### Verificar los reportes y el CSV

`npm run verify:reports` crea fixtures reales con `service_role` (planes, miembros,
suscripciones, pagos pagados y pendientes, una clase con sesiones, reservas y
`access_logs` permitidos y denegados), ejecuta los 11 agregadores y el serializador
CSV, comprueba cada definición de la spec y elimina todo al terminar.

```bash
npm run verify:reports
npm run verify:reports -- --keep
```

- No requiere una cuenta admin: los agregadores y el serializador son funciones puras.
- `--keep`: conserva los fixtures e imprime sus identificadores.
- Requiere `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en `.env` o
  `.env.local`; la clave de servicio nunca sale de este proceso de Node.

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run start` | Servidor de producción |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificación de tipos (`tsc --noEmit`) |
| `npm run create-admin` | Crea o promueve el primer administrador |
| `npm run check-booking-concurrency` | Prueba de concurrencia del cupo de reservas |
| `npm run verify:classes-bookings` | Verificación end-to-end de clases y reservas |
| `npm run verify:reports` | Verificación de los 11 reportes y del CSV |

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
| `/dashboard/reports` | Solo admin | 11 reportes con filtros y exportación |
| `/api/reports/[report]/export` | Solo admin | CSV del reporte y rango |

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
  create-admin.mjs      primer administrador (service_role, solo servidor)
  check-booking-concurrency.mjs  prueba de concurrencia del cupo
```

## Documentación

- [`AGENTS.md`](./AGENTS.md) — instrucciones permanentes para OpenCode.
- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — etapas, progreso y pendientes generales.
- [`docs/REQUIREMENTS.md`](./docs/REQUIREMENTS.md) — alcance funcional y reglas de negocio.
- [`docs/DATABASE.md`](./docs/DATABASE.md) — modelo de datos, relaciones, restricciones y RLS.
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — capas, estructura y flujos de la aplicación.
- [`docs/TESTING.md`](./docs/TESTING.md) — comandos, pruebas y criterios de verificación.
