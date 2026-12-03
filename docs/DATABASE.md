# Base de datos y seguridad — Fit IA

## 1. Propósito y criterio de uso

Este documento organiza el modelo de datos descrito en el prompt maestro original. Debe utilizarse junto con las migraciones reales de `supabase/migrations`.

**Regla importante:** las migraciones aplicadas y el esquema remoto son la fuente de verdad de la base de datos existente. La descripción de este documento es el modelo funcional de referencia; antes de cambiar columnas, tipos, estados o relaciones, compara este documento con las migraciones y el esquema real. No asumas que una especificación antigua coincide exactamente con la base desplegada.

## 2. Convenciones generales

- Motor: PostgreSQL administrado por Supabase.
- Identificadores: UUID como clave primaria.
- Fechas de creación: `timestamptz` para instantes; `date` para fechas de negocio; `time` para horarios recurrentes.
- Importes: `numeric`, nunca `float`.
- CI: `text`, obligatorio y único en `members`; no convertirlo a número.
- Relaciones: claves foráneas explícitas y reglas de borrado deliberadas.
- Estados: restricciones `CHECK` o tipos controlados equivalentes.
- Índices: crear índices para búsquedas, joins, filtros y ordenamientos frecuentes.
- Zona horaria inicial del gimnasio: `America/La_Paz`.

## 3. Tablas del modelo funcional

El prompt original define las siguientes diez tablas. Los nombres de columnas se presentan como referencia; confirma tipos, nulabilidad, defaults y nombres exactos con las migraciones.

### 3.1 `gym_users`

Perfil de aplicación asociado a una cuenta de Supabase Auth.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK, FK a `auth.users` | Identificador de cuenta |
| `full_name` | `text` | Nombre visible |
| `role` | `text`, `admin` o `receptionist` | Rol de aplicación |
| `created_at` | `timestamptz` | Alta del perfil |

El rol debe asignarse desde un contexto confiable de servidor. El README documenta el uso de `app_metadata.role` y un trigger que crea/copia el perfil; confirma el nombre y comportamiento exactos del trigger en las migraciones.

### 3.2 `gym_config`

Configuración del gimnasio.

| Columna | Tipo de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `gym_name` | `text` | Nombre |
| `address` | `text` | Dirección |
| `phone` | `text` | Teléfono |
| `email` | `text` | Correo |
| `timezone` | `text` | Zona horaria IANA |
| `opening_time` | `time` | Hora de apertura |
| `closing_time` | `time` | Hora de cierre |
| `created_at` | `timestamptz` | Creación |

El modelo debe definir cómo se garantiza que exista una única configuración activa para el gimnasio.

### 3.3 `members`

Personas registradas.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `name` | `text`, NOT NULL | Nombre completo |
| `ci` | `text`, UNIQUE, NOT NULL | Cédula de identidad |
| `phone` | `text` | Teléfono |
| `email` | `text` | Correo |
| `profile_image` | `text` | Referencia/URL de fotografía |
| `status` | `text`: `active`/`inactive` | Estado del miembro |
| `created_at` | `timestamptz` | Alta |

No almacenar CI como tipo numérico. Evitar que las vistas, logs y reportes expongan el CI completo sin necesidad.

### 3.4 `memberships`

Catálogo de planes.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `name` | `text` | Nombre del plan |
| `price` | `numeric` | Precio del plan |
| `duration_days` | `integer` | Duración en días |
| `benefits` | `text[]` | Beneficios |
| `is_active` | `boolean` | Disponibilidad |
| `created_at` | `timestamptz` | Creación |

Validar precio no negativo y duración positiva.

### 3.5 `member_memberships`

Historial de suscripciones/planes asignados a un miembro.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `member_id` | `uuid`, FK a `members` | Miembro |
| `membership_id` | `uuid`, FK a `memberships` | Plan contratado |
| `start_date` | `date` | Inicio de vigencia |
| `end_date` | `date` | Fin de vigencia |
| `price_at_purchase` | `numeric` | Precio histórico pagado |
| `status` | `text`: `active`/`pending`/`expired`/`cancelled` | Estado |
| `registered_by` | `uuid` | Usuario que registró |
| `created_at` | `timestamptz` | Creación |

Conservar esta tabla como historial. No sustituir el registro anterior cuando hay renovación. Validar que `end_date` no sea anterior a `start_date` y que el precio histórico no sea negativo.

### 3.6 `payments`

Registro de pagos recibidos fuera de la aplicación.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `member_id` | `uuid`, FK a `members` | Miembro que paga |
| `member_membership_id` | `uuid`, FK a `member_memberships`, nullable | Suscripción asociada |
| `amount` | `numeric` | Importe |
| `concept` | `text` | Concepto |
| `payment_date` | `date` | Fecha de pago |
| `method` | `text`: `cash`/`transfer`/`pos` | Medio recibido |
| `status` | `text`: `paid`/`pending` | Estado |
| `notes` | `text` | Observaciones |
| `registered_by` | `uuid` | Usuario responsable |
| `created_at` | `timestamptz` | Creación |

No conectar con pasarelas. El estado `pending` no activa ni renueva una suscripción. La confirmación que active una renovación debe ser idempotente y transaccional.

### 3.7 `classes`

Catálogo de clases.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `name` | `text` | Nombre |
| `instructor` | `text` | Instructor |
| `duration_minutes` | `integer` | Duración |
| `is_active` | `boolean` | Estado |
| `created_at` | `timestamptz` | Creación |

Validar duración positiva.

### 3.8 `class_sessions`

Instancias programadas de una clase.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `class_id` | `uuid`, FK a `classes` | Clase |
| `session_date` | `date` | Día |
| `start_time` | `time` | Hora inicial |
| `capacity` | `integer` | Capacidad máxima |
| `status` | `text`: `scheduled`/`cancelled`/`completed` | Estado |
| `created_at` | `timestamptz` | Creación |

Validar capacidad positiva. La capacidad no puede reducirse por debajo del número de reservas ocupadas.

### 3.9 `bookings`

Reserva de un miembro para una sesión concreta.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `member_id` | `uuid`, FK a `members` | Miembro |
| `class_session_id` | `uuid`, FK a `class_sessions` | Sesión |
| `status` | `text`: `confirmed`/`cancelled`/`attended` | Estado |
| `created_at` | `timestamptz` | Creación |

El modelo funcional requiere unicidad de `(member_id, class_session_id)` para evitar filas de reserva duplicadas y permitir reactivar una reserva cancelada. La reserva debe comprobar elegibilidad del miembro, vigencia de suscripción, estado de la clase/sesión y cupo dentro de una operación protegida.

### 3.10 `access_logs`

Registro de intentos de ingreso.

| Columna | Tipo/condición de referencia | Descripción |
| --- | --- | --- |
| `id` | `uuid`, PK | Identificador |
| `member_id` | `uuid`, FK a `members`, nullable | Miembro identificado, si existe |
| `decision` | `text`: `allowed`/`denied` | Resultado |
| `reason` | `text` | Motivo |
| `method` | `text`: `voice`/`manual` | Método de entrada del CI |
| `user_id` | `uuid`, nullable | Usuario responsable |
| `checked_at` | `timestamptz` | Instante del intento |

**Prohibido almacenar el CI completo** en esta tabla. Si no existe el miembro, se registra el intento sin conservar el número dictado.

## 4. Relaciones principales

```text
auth.users 1 ─── 0..1 gym_users
members    1 ─── N member_memberships
memberships 1 ── N member_memberships
members    1 ─── N payments
member_memberships 1 ── N payments (relación opcional desde payment)
classes    1 ─── N class_sessions
class_sessions 1 ─ N bookings
members    1 ─── N bookings
members    1 ─── N access_logs (relación opcional desde access_logs)
gym_users 1 ─── N pagos/accesos registrados, según las FK implementadas
```

Las relaciones indicadas deben confirmarse contra las FK reales. Define explícitamente `ON DELETE` para evitar borrar accidentalmente historiales o entidades referenciadas. En muchos casos será preferible impedir el borrado o usar desactivación lógica.

## 5. Restricciones e índices

Como mínimo, el diseño debe considerar:

- `members.ci` único y no nulo.
- `bookings(member_id, class_session_id)` único.
- `CHECK` para roles y estados permitidos.
- Importes `>= 0` y duraciones/capacidades positivas.
- Fechas de inicio y fin coherentes.
- Índices sobre FK utilizadas en joins.
- Índices para búsquedas de miembros por CI y filtros habituales por fecha/estado.
- Índices para consultar sesiones por fecha/estado y reservas por sesión/miembro.
- Índices para historial de acceso por `checked_at`, resultado y miembro.

No crees índices duplicados: verifica los índices existentes primero.

## 6. Seguridad y RLS

RLS debe estar habilitado en todas las tablas con información del gimnasio. Las políticas deben derivar el rol desde una fuente protegida; la interfaz no es un límite de seguridad.

El README fuente documenta las funciones auxiliares `current_gym_role()`, `is_admin()` e `is_staff()` como `SECURITY DEFINER`, con `search_path = ''` y sin acceso `anon`. Confirma las definiciones reales en migraciones antes de modificarlas.

Principios:

- `admin`: permisos completos dentro del sistema.
- `receptionist`: solo operaciones autorizadas para recepción.
- `anon`: sin acceso a datos privados ni ejecución de funciones privilegiadas.
- No conceder escrituras directas que deban pasar por RPC.
- No confiar en `user_metadata` ni en campos de rol enviados por el cliente.
- Revocar permisos innecesarios, incluidos `EXECUTE` para `anon` y `TRUNCATE` para roles que no los necesiten.
- Las funciones privilegiadas deben validar explícitamente el rol, los argumentos y el contexto de la sesión.
- Usar `service_role` únicamente en procesos de servidor/local confiables, nunca en el navegador.

## 7. Operaciones atómicas y RPC

El README fuente documenta estas funciones para las escrituras de clases, sesiones y reservas:

- `save_class_session`
- `set_class_session_status`
- `book_class_session`
- `cancel_booking`
- `set_booking_attendance`

Las escrituras de `class_sessions` y `bookings` deben pasar por las funciones protegidas correspondientes; el acceso directo de escritura desde PostgREST debe rechazarse cuando así lo establezca la migración.

Para pagos y renovaciones, implementar una operación transaccional e idempotente que:

1. Verifique el rol y el pago.
2. Evite confirmar/procesar dos veces el mismo pago.
3. Calcule las fechas según la zona horaria del gimnasio.
4. Cree o active la suscripción conservando el historial.
5. Relacione el pago con la suscripción resultante.
6. Devuelva un resultado seguro y explícito.

Para control de acceso, la función del servidor/RPC debe autenticar al usuario, buscar el CI, aplicar las reglas de vigencia y registrar la decisión en una misma operación lógica. No debe aceptar la decisión `allowed` del cliente.

## 8. Migraciones

- Ubicación: `supabase/migrations/`.
- Cada cambio de esquema debe tener una migración nueva, ordenada y con nombre descriptivo.
- No edites una migración que ya se aplicó a un entorno compartido para cambiar su efecto histórico.
- Revisa los cambios SQL antes de aplicarlos.
- Asegúrate de que índices, políticas, grants, funciones, triggers y restricciones estén incluidos cuando correspondan.
- Prueba migraciones y funciones en un entorno de desarrollo antes de producción.
- Actualiza este documento cuando el esquema real cambie.

## 9. Verificación antes de modificar el esquema

1. Inspecciona los archivos de `supabase/migrations/`.
2. Comprueba el esquema remoto o local con las herramientas de Supabase disponibles.
3. Compara tablas, columnas, tipos, defaults, restricciones, índices, FK y RLS.
4. Identifica si hay datos existentes que deban preservarse.
5. Diseña una migración incremental y un procedimiento de reversión/recuperación razonable.
6. Actualiza las pruebas que dependan del contrato de la base de datos.
