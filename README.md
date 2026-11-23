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

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm run start` | Servidor de producción |
| `npm run lint` | ESLint |
| `npm run typecheck` | Verificación de tipos (`tsc --noEmit`) |
| `npm run create-admin` | Crea o promueve el primer administrador |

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
| `/dashboard/classes` y siguientes | Según rol | Etapas 4–7 |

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
```

## Documentación

- [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) — etapas, arquitectura y criterios.
- [`AGENTS.md`](./AGENTS.md) — especificación funcional completa.
