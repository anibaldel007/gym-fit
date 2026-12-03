# Arquitectura técnica — Fit IA

## 1. Objetivo

Documentar la organización técnica de Fit IA para mantener una separación clara entre interfaz, lógica de negocio, autenticación y persistencia. Este documento combina la arquitectura descrita en los archivos fuente con la estructura que el README reporta como existente. Cuando haya diferencias, prevalecen el código, `package.json`, el lockfile y las migraciones efectivas.

## 2. Stack

| Capa | Tecnología documentada |
| --- | --- |
| Framework web | Next.js 16, App Router |
| UI | React 19, TypeScript, Tailwind CSS 4 |
| Componentes | shadcn/ui, Radix UI, Lucide |
| Tipografía | Plus Jakarta Sans vía `next/font` |
| Backend de aplicación | Server Components, Server Actions y Route Handlers de Next.js |
| Datos | Supabase PostgreSQL |
| Autenticación | Supabase Auth y `@supabase/ssr` |
| Autorización | RLS y rol de aplicación |
| Validación | Zod y React Hook Form |
| Tablas | TanStack Table |
| Gráficos | Recharts |
| Calendario | FullCalendar |

Comprueba las versiones instaladas antes de utilizar APIs. En particular, revisa la documentación local de la versión de Next.js instalada, porque Next.js 16 introduce convenciones y cambios que pueden diferir de ejemplos antiguos.

## 3. Principios arquitectónicos

1. **Server-first:** renderizar en servidor por defecto; enviar al cliente solo la interactividad necesaria.
2. **Seguridad por capas:** autenticación en servidor, autorización en cada operación sensible y RLS en PostgreSQL.
3. **Separación de responsabilidades:** componentes visuales no contienen lógica de persistencia ni SQL.
4. **Validación confiable:** validar datos en el servidor, aunque el formulario también valide.
5. **Operaciones críticas atómicas:** concurrencia, renovaciones y control de acceso se protegen en la base de datos.
6. **Historial preservado:** operaciones de negocio no deben destruir registros históricos.
7. **Sin éxito simulado:** la UI refleja la respuesta real de persistencia y autorización.
8. **Evolución incremental:** cada capacidad se entrega mediante una spec aprobada y migraciones controladas.

## 4. Capas y responsabilidades

### 4.1 Interfaz (`src/app` y `src/components`)

- `src/app`: rutas, layouts, páginas y endpoints.
- `src/components/ui`: componentes base de shadcn/ui.
- `src/components/layout`: shell del dashboard, navegación, sidebar y elementos comunes.
- `src/components/landing`: secciones de la landing.
- `src/components/auth`: formularios de autenticación.
- `src/components/<dominio>`: componentes específicos de cada módulo.

Las páginas y componentes de servidor solicitan datos a las capas de servidor. Los componentes cliente se reservan para formularios interactivos, calendarios, tablas con estado cliente, dictado de voz y controles que necesiten APIs del navegador.

### 4.2 Acciones y endpoints

- `src/actions`: Server Actions para mutaciones iniciadas desde la aplicación.
- `src/app/api`: Route Handlers para endpoints HTTP concretos (por ejemplo, exportaciones o funcionalidades del navegador que necesiten un endpoint).
- Cada acción o endpoint sensible verifica la sesión, el rol y la validez de los datos en servidor.

No crees endpoints redundantes para operaciones que se resuelven mejor mediante Server Actions. No conviertas una Server Action en un sustituto de una política RLS.

### 4.3 Servicios y dominio

- `src/services`: acceso a datos y operaciones de negocio del lado servidor.
- Los servicios centralizan consultas, transformaciones y llamadas a funciones RPC.
- Las reglas complejas no deben duplicarse entre componentes, Server Actions y Route Handlers.
- Cuando una operación deba ser atómica o concurrente, la garantía definitiva debe estar en PostgreSQL/RPC.

### 4.4 Bibliotecas compartidas

- `src/lib/supabase`: clientes de Supabase para los contextos cliente/servidor y utilidades de entorno/sesión.
- `src/lib/auth`: lectura de sesión, redirecciones y helpers de autenticación.
- `src/lib/validations`: esquemas Zod.
- `src/lib/utils`: utilidades compartidas y formateadores.
- `src/hooks`: hooks cliente reutilizables.
- `src/types`: tipos de dominio y tipos generados de base de datos.

El README fuente menciona `src/proxy.ts` para refrescar la sesión y aplicar redirecciones optimistas. Verifica la implementación presente y las convenciones de Next.js instalado antes de tocar ese archivo.

### 4.5 Persistencia (`supabase`)

- `supabase/migrations`: historial versionado de cambios SQL.
- `supabase/seed.sql`: datos iniciales opcionales; no usar datos ficticios como sustituto de producción.
- PostgreSQL mantiene constraints, índices, RLS, funciones, triggers y operaciones atómicas.

## 5. Flujo de una petición autenticada

```text
Navegador
   │
   ▼
Next.js (proxy / route / page)
   │  refresca/verifica sesión cuando corresponde
   ▼
Server Component / Server Action / Route Handler
   │  valida entrada (Zod) y rol
   ▼
Servicio de dominio (servidor)
   │
   ├── consulta Supabase con contexto de usuario
   │       └── RLS aplica permisos en PostgreSQL
   │
   └── RPC para operación crítica/atómica
           └── valida rol, reglas y transacción
   ▼
Respuesta tipada y segura
   ▼
Interfaz actualiza datos y muestra estado real
```

No se debe confiar en un rol, identidad, precio, fecha de vigencia ni decisión de acceso enviado por el navegador cuando pueda obtenerse o verificarse en el servidor.

## 6. Autenticación y autorización

- Supabase Auth administra las credenciales y sesiones.
- Los perfiles de la aplicación se mantienen en `gym_users`.
- El README fuente documenta el rol en `app_metadata.role`, con copia hacia el perfil mediante trigger.
- La sesión se verifica en servidor mediante `auth.getClaims()` según el README.
- El proxy de Next.js puede refrescar la sesión y realizar redirecciones optimistas; la autorización real se repite en layouts/acciones/servicios y RLS.
- El registro público está deshabilitado en la configuración documentada.
- El primer administrador se crea con el script `npm run create-admin`; la clave `service_role` solo se usa localmente/en servidor.

RLS es obligatoria. Una redirección del proxy o la ausencia de un botón no constituye autorización suficiente.

## 7. Organización de rutas

Estructura de referencia descrita por el README:

```text
src/app/
  (public)/
    page.tsx
    login/
    forgot-password/
    reset-password/
  (dashboard)/
    dashboard/
      page.tsx
      members/
      memberships/
      classes/
      bookings/
      payments/             # alcance previsto
      access-control/       # alcance previsto
      access-history/       # alcance previsto
      reports/              # alcance previsto
      users/                # alcance previsto
      settings/             # alcance previsto
  auth/callback/
  api/
```

La estructura real puede evolucionar con una justificación técnica. No crees carpetas vacías solo para reproducir este árbol.

## 8. Flujos de dominio que requieren atención especial

### Clases y reservas

El README documenta las funciones `save_class_session`, `set_class_session_status`, `book_class_session`, `cancel_booking` y `set_booking_attendance`. Las escrituras de sesiones y reservas pasan por RPC protegidas; las reglas de cupos deben ser resistentes a solicitudes simultáneas.

### Pagos y renovaciones

La aplicación registra pagos externos. Una confirmación y la renovación resultante deben ejecutarse de forma transaccional e idempotente, preservando el historial.

### Control de acceso

El navegador puede transcribir el dictado del CI, pero el backend determina la autorización. La operación debe registrar el resultado y no guardar el CI completo en el historial.

## 9. Variables de entorno y secretos

La configuración documentada está en `.env.example` y se completa en `.env.local`. Las variables que aparecen en el README fuente incluyen:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (o `NEXT_PUBLIC_SUPABASE_ANON_KEY` en proyectos que aún usen la clave heredada)
- `SUPABASE_SERVICE_ROLE_KEY` (solo servidor/local confiable)
- `NEXT_PUBLIC_SITE_URL`

Nunca incluir secretos en el repositorio. No exponer `service_role` con prefijo `NEXT_PUBLIC_` ni importarla en módulos cliente.

## 10. Estructura de referencia del repositorio

```text
src/
  app/
  components/
    ui/
    layout/
    landing/
    auth/
    <dominio>/
  lib/
    supabase/
    auth/
    validations/
    utils/
  services/
  actions/
  hooks/
  types/
supabase/
  migrations/
  seed.sql
scripts/
docs/
specs/
.agents/skills/
```

Esta es una guía, no una obligación de crear cada carpeta de inmediato. Mantén el árbol actual del proyecto cuando ya tenga una organización funcional.

## 11. Cambios arquitectónicos

Antes de cambiar una capa, una biblioteca, el sistema de autenticación o la forma de acceso a datos:

1. Crea o actualiza una spec mediante `/spec`.
2. Describe impacto, alternativas, riesgos, datos y compatibilidad.
3. Espera aprobación humana.
4. Implementa con `/spec-impl` y cambios pequeños.
5. Actualiza `README.md`, este documento y las pruebas afectadas.
