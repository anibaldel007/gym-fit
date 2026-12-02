# SPEC 03 — Control de acceso por dictado de CI

> **Estado:** Implemented
> **Depende de:** SPEC 01 (convenciones de RPC, contrato de `outcome` y hardening de grants) y SPEC 02 (`gym_today()`, suscripciones `pending` que no habilitan ingreso y normalización a `expired`)
> **Fecha:** 2026-11-30
> **Objetivo:** Verificar en el servidor, desde el CI dictado o tecleado, si un miembro puede ingresar hoy al gimnasio, registrar cada intento sin guardar el CI completo y mostrarlo en una pantalla de recepción que funciona también sin voz.

---

## Por qué existe esta spec

`access_logs` existe desde la migración inicial, pero nada la escribe y no hay forma de autorizar un ingreso. El criterio de la Etapa 6 es que el cliente no pueda alterar la decisión: por eso la verificación vive en `verify_access`, una función `SECURITY DEFINER` que evalúa identidad, estado del miembro, suscripción y plan con la zona horaria del gimnasio, y registra el intento en la misma transacción.

La voz es solo un método de entrada. El micrófono nunca decide ni envía: llena un campo editable que el recepcionista revisa y confirma. Sin Web Speech API, la pantalla sigue funcionando con el teclado.

---

## Alcance

**Dentro:**

- Pantalla `/dashboard/access-control`: reloj con la zona del gimnasio, botón grande de micrófono, campo CI editable, teclado numérico manual, botón «Verificar acceso» y botón de pantalla completa.
- Hook `useSpeechRecognition` con detección de soporte, idioma `es-BO` con reintento único en `es-ES` y mapeo de errores de permiso, red y audio.
- Parser de números dictados en español a dígitos, con reglas explícitas y resultado ambiguo cuando no hay interpretación única.
- RPC `verify_access(p_ci text, p_method text)` `SECURITY DEFINER` con validación de rol, normalización del CI, evaluación de membresía y plan, registro en `access_logs` y respuesta con datos mínimos.
- Pantalla de resultado permitido/denegado con el mensaje exacto de cada motivo, cuenta atrás de 8 segundos y cierre manual.
- Historial mínimo en `/dashboard/access-history`: tabla paginada, filtros por fecha, resultado, método y texto, y contadores del día.
- Adaptador `AccessGate` no-op para una futura integración con torniquetes, sin simular aperturas.
- Enlaces reales en el sidebar para ambos roles.
- Scripts `npm run verify:access` y `npm run check:spoken-ci`, y documentación en `README.md`.

**Fuera del alcance (para specs futuras):**

- Integración real con torniquetes, cerraduras eléctricas o controladores de acceso.
- Biometría de voz, grabación o almacenamiento de audio.
- Límite de intentos por usuario o IP (protección contra fuerza bruta de CI).
- Funcionamiento sin conexión o cola de reintentos.
- Ranking de miembros con más asistencias, reportes de accesos, exportación CSV y estadísticas históricas (Etapa 7).
- Edición o borrado manual de registros de acceso desde la UI.
- Portal del miembro o autoservicio.
- Notificaciones por correo o mensajería.

---

## Modelo de datos

No hay tablas nuevas. `access_logs` ya existe y pasa a tener un contrato cerrado. Se añade una función auxiliar de fechas y dos índices.

### Cambios de esquema

```sql
alter table public.access_logs
  alter column reason set not null,
  add constraint access_logs_reason_check check (
    reason in (
      'allowed', 'invalid_ci', 'ci_not_found', 'member_inactive',
      'membership_disabled', 'membership_pending',
      'membership_not_started', 'membership_expired', 'no_membership'
    )
  ),
  add constraint access_logs_reason_consistent
    check ((decision = 'allowed') = (reason = 'allowed'));

create index access_logs_method_checked_at_idx
  on public.access_logs (method, checked_at desc);

create index members_ci_digits_idx
  on public.members (regexp_replace(ci, '\D', '', 'g'));

revoke insert, update, delete on public.access_logs from authenticated;
```

- Hoy la tabla tiene 0 filas (verificado el 2026-11-30), así que `SET NOT NULL` y los `CHECK` no requieren migración de datos. Si otro entorno tuviera filas, hay que mapearlas antes.
- `regexp_replace` es `IMMUTABLE`, por eso sirve para un índice de expresión. Hoy los 3 miembros tienen CI solo numérico.
- `authenticated` conserva solo `SELECT`; hoy PostgREST le concede `INSERT`/`UPDATE`/`DELETE` por defecto y RLS los bloquea, pero el `REVOKE` los elimina como defensa en profundidad.
- El índice funcional no es único: dos CIs que solo difieran en separadores serían ambiguos. Se resuelve con `LIMIT 1` determinista y queda como riesgo documentado.

### Catálogo de motivos

| Código | Condición | Mensaje en pantalla |
| --- | --- | --- |
| `allowed` | Suscripción `active`, plan `is_active`, `start_date <= hoy <= end_date` | ACCESO PERMITIDO |
| `invalid_ci` | CI vacío o, tras quitar no dígitos, fuera de 3–20 dígitos | CI inválido |
| `ci_not_found` | Ningún miembro con ese CI en dígitos | CI no registrado |
| `member_inactive` | Miembro encontrado con `status = 'inactive'` | Miembro inactivo |
| `membership_disabled` | Suscripción `active` con `end_date >= hoy` de un plan `is_active = false` | Membresía desactivada |
| `membership_pending` | Suscripción `pending` con `end_date >= hoy` | Membresía pendiente |
| `membership_not_started` | Suscripción `active`, plan activo y `start_date > hoy` | Membresía todavía no vigente |
| `membership_expired` | Suscripción `active`/`expired` con `end_date < hoy` | Membresía vencida |
| `no_membership` | Sin suscripciones `active`/`pending` relevantes | No existe una suscripción vigente |

**Precedencia (identidad primero):** `invalid_ci` → `ci_not_found` → `member_inactive` → `membership_disabled` → `membership_pending` → `membership_not_started` → `membership_expired` → `no_membership`.

Cada verificación se detiene en el primer motivo que aplica. Un miembro inactivo con membresía vencida recibe `member_inactive`; uno con pago pendiente y otra membresía vencida recibe `membership_pending`.

### Función pública nueva

| Función | Firma | Retorno | Rol |
| --- | --- | --- | --- |
| `verify_access` | `(p_ci text, p_method text)` | `(decision text, reason text, log_id uuid, checked_at timestamptz, member_name text, member_ci_masked text, member_photo_url text, membership_name text, membership_end_date date)` | admin, receptionist |

```sql
create or replace function public.verify_access(p_ci text, p_method text)
returns table (
  decision text,
  reason text,
  log_id uuid,
  checked_at timestamptz,
  member_name text,
  member_ci_masked text,
  member_photo_url text,
  membership_name text,
  membership_end_date date
)
language plpgsql
security definer
set search_path = ''
```

Reglas de la función:

- **Rol.** Si `public.is_staff()` es falso, lanza `insufficient_privilege` (`42501`). `anon` no tiene `EXECUTE`.
- **Método.** `p_method` debe ser `voice` o `manual`; cualquier otro valor lanza `invalid_parameter_value` (`22023`) y no registra nada.
- **Normalización.** `v_ci := regexp_replace(coalesce(p_ci, ''), '\D', '', 'g')`. La búsqueda compara contra `regexp_replace(members.ci, '\D', '', 'g')`.
- **Sin mutaciones.** No llama a `expire_stale_memberships`: la decisión es de solo lectura sobre membresías y pagos. Una suscripción `active` con `end_date` pasado sigue como estaba y se reporta `membership_expired`.
- **Selección.** Cuando aplica un motivo, devuelve los datos de la suscripción con `max(end_date)` dentro de esa categoría. Para `allowed`, la suscripción vigente con `end_date` más lejana.
- **Datos mínimos.** Devuelve el CI ya enmascarado y nunca el completo:
  `case when length(v_ci) > 3 then repeat('•', length(v_ci) - 3) || right(v_ci, 3) else repeat('•', length(v_ci)) end`.
- **Registro.** Inserta siempre una fila en `access_logs` con `member_id` (o `null`), `decision`, `reason`, `method`, `user_id = auth.uid()` y `checked_at = now()`, y devuelve el `id` y el `checked_at` insertados. `invalid_ci` se registra con `member_id` nulo y sin guardar el CI.
- **Concurrencia.** No toma bloqueos: dos verificaciones simultáneas producen dos filas. El registro es un hecho, no un estado.
- **Grants.** `REVOKE ALL ... FROM public, anon` y `GRANT EXECUTE ... TO authenticated`.

### Función auxiliar de fechas

| Función | Firma | Retorno | Uso |
| --- | --- | --- | --- |
| `gym_day_bounds` | `(p_date date default null)` | `(day date, start_at timestamptz, end_at timestamptz)` | Convierte un día del gimnasio en el rango de instantes que usa el historial (`checked_at >= start_at and checked_at < end_at`). |

`SECURITY INVOKER`, `SET search_path = ''`, `GRANT EXECUTE TO authenticated`. Usa `gym_config.timezone` con `America/La_Paz` como respaldo. Evita calcular offsets horarios en TypeScript.

---

## Plan de implementación

1. **Migración y RPC.** Crear `supabase/migrations/<timestamp>_access_control.sql` con el `ALTER` de `access_logs`, los dos índices, el `REVOKE`, `gym_day_bounds` y `verify_access`. Aplicar con `supabase db push` y regenerar `src/types/database.ts`. Verificar por SQL un `allowed`, un `ci_not_found`, un `invalid_ci` y que cada llamada deja exactamente una fila.
2. **Tipos y catálogo.** `src/types/access.ts` (`AccessVerifyInput`, `AccessVerifyResult`, `AccessReason`, `AccessHistoryItem`, `AccessHistoryFilters`, `AccessHistoryPage`, `AccessStats`) y en `src/types/domain.ts` los `ACCESS_REASONS` y `ACCESS_REASON_LABELS` con el mensaje en español de cada código.
3. **Parser.** `src/lib/access/parse-spoken-ci.ts` con `parseSpokenCi(text)` y el resultado `{ ok: true, digits } | { ok: false, reason: 'empty' | 'unrecognized' | 'ambiguous' }`. Usar solo sintaxis borrable de TypeScript (sin `enum` ni propiedades de parámetro) para que `scripts/check-spoken-ci.mjs` lo importe con el type stripping nativo de Node 25. Añadir `npm run check:spoken-ci` con la tabla de casos.
4. **Hook de voz.** `src/types/speech.ts` con las interfaces mínimas de `SpeechRecognition` que faltan en `lib.dom`, y `src/hooks/use-speech-recognition.ts`: `isSupported`, `isListening`, `transcript`, `interimTranscript`, `error`, `start()`, `stop()`, `reset()`. `continuous = false`, `interimResults = true`, `maxAlternatives = 1`, limpieza con `abort()` al desmontar y reintento único con `es-ES` ante `language-not-supported`. No guarda audio.
5. **Adaptador de puerta.** `src/lib/access/gate.ts` con `AccessGateEvent`, `AccessGate` y `noopAccessGate`. La acción lo invoca solo tras un `allowed`; hoy no hace nada y no hay UI de puerta.
6. **Validaciones.** `src/lib/validations/access.ts` con Zod: `accessVerifySchema` (normaliza a dígitos y exige 3–20; `method` en `voice`/`manual`) y `accessHistoryFiltersSchema` (rango de fechas, decisión, método, texto y página).
7. **Lectura.** `src/services/access.ts`: `getAccessScreenContext()` (nombre y zona horaria del gimnasio más el instante del servidor), `getAccessHistoryPage(filters)` (llama a `gym_day_bounds`, filtra por `checked_at`, une `members` y `gym_users`, orden `checked_at desc`, página de 20) y `getAccessStats(day)` (intentos, permitidos y denegados). Enmascarar el CI en el servicio; el cliente nunca recibe el completo.
8. **Acción.** `src/actions/access.ts` con `verifyAccess(input)`: `requireUser()`, Zod, `rpc('verify_access', { p_ci, p_method }).single()`, mapeo de `42501` y errores de red a mensajes en español, `getAccessGate().notify(...)` si la decisión es `allowed`, y `actionOk`. Sin `revalidatePath`: el historial se renderiza por request.
9. **Pantalla de recepción.** `/dashboard/access-control` como Server Component (`connection()`, `instant = false`) más `loading.tsx`, y en `src/components/access-control/`: `access-control-screen.tsx` (orquestador cliente), `reception-clock.tsx` (offset del servidor, `Intl` con la zona del gimnasio), `voice-button.tsx`, `ci-input.tsx`, `manual-keypad.tsx` y `fullscreen-toggle.tsx` (Fullscreen API sobre el contenedor, sin ruta nueva).
10. **Resultado.** `access-result.tsx` a pantalla completa con verde/rojo, mensaje grande, nombre, foto o iniciales, CI enmascarado, plan, vencimiento, hora y motivo. Cuenta atrás de 8 s visible, «Nuevo ingreso», cierre con Esc, `role="alertdialog"` y foco en el botón. Un error de red muestra toast, no decisión y conserva el CI.
11. **Historial.** `/dashboard/access-history` con `PageHeader`, tarjetas de hoy, `access-history-filters.tsx`, `access-history-table.tsx` (TanStack Table, página de 20), `loading.tsx` y estado vacío. Columnas: miembro, CI parcial, fecha, hora, resultado, motivo, método y usuario.
12. **Integración.** Reemplazar en `sidebar-content.tsx` los dos ítems `upcoming` por enlaces reales para `ALL_ROLES`. Ajustar en `IMPLEMENTATION_PLAN.md` la Etapa 6 (historial mínimo) y la Etapa 7 (reportes, ranking y CSV).
13. **Verificación y documentación.** `scripts/verify-access.mjs` con fixtures por `service_role` y limpieza, `npm run verify:access`, sección «Control de acceso» en `README.md` y variables opcionales en `.env.example`. Marcar la Etapa 6 solo cuando los criterios pasen.

---

## Criterios de aceptación

- [ ] `verify_access` devuelve `allowed` con nombre, CI enmascarado, plan, vencimiento y `checked_at` para un miembro activo con suscripción vigente y plan activo.
- [ ] Devuelve `invalid_ci` para CI vacío, `12` y `abc`.
- [ ] Devuelve `ci_not_found` para un CI de 9 dígitos inexistente.
- [ ] Devuelve `member_inactive` para un miembro inactivo con suscripción vigente.
- [ ] Devuelve `membership_disabled` cuando la suscripción que cubre hoy pertenece a un plan con `is_active = false`.
- [ ] Devuelve `membership_pending` cuando la suscripción relevante está `pending`.
- [ ] Devuelve `membership_not_started` cuando la suscripción activa empieza mañana.
- [ ] Devuelve `membership_expired` cuando la última suscripción terminó ayer.
- [ ] Devuelve `no_membership` para un miembro activo sin suscripciones y para uno con solo suscripciones `cancelled` o `pending` vencidas.
- [ ] Con miembro inactivo y suscripción vencida a la vez, devuelve `member_inactive`.
- [ ] Con suscripción pendiente y otra vencida, devuelve `membership_pending`.
- [ ] Cada llamada, permitida o denegada, inserta exactamente una fila en `access_logs` con `decision`, `reason`, `method`, `user_id` y `checked_at`.
- [ ] Un intento `invalid_ci` deja `member_id` nulo y no guarda el CI en ninguna columna.
- [ ] `access_logs` no tiene columna de CI y la respuesta del RPC no incluye el CI completo.
- [ ] `member_ci_masked` muestra solo los últimos 3 dígitos y el resto como `•`.
- [ ] El RPC solo acepta `p_ci` y `p_method`; la decisión no depende de ningún otro parámetro.
- [ ] `anon` no puede ejecutar `verify_access`; un recepcionista sí; un usuario sin perfil recibe `42501`.
- [ ] `INSERT`, `UPDATE` y `DELETE` directos sobre `access_logs` con la clave pública fallan con `42501`, incluso como admin.
- [ ] Un `reason` fuera del catálogo es rechazado por el `CHECK`.
- [ ] Dos verificaciones simultáneas del mismo CI generan dos filas en `access_logs`.
- [ ] `verify_access` no modifica `member_memberships` ni `payments`: una suscripción vencida sigue como estaba tras la llamada.
- [ ] `/dashboard/access-control` muestra el reloj en la zona de `gym_config` y avanza cada segundo.
- [ ] El botón de micrófono inicia el reconocimiento; ante `language-not-supported` con `es-BO`, reintenta una vez con `es-ES`.
- [ ] Si se deniega el permiso de micrófono, se muestra un mensaje claro y el campo y el teclado manual siguen operativos.
- [ ] En un navegador sin Web Speech API, el micrófono no se muestra o queda deshabilitado con explicación, y el flujo manual funciona completo.
- [ ] `npm run check:spoken-ci` valida: `siete cinco tres` → `753`, `7 5 3` → `753`, `dos mil quinientos` → `2500`, `veintitrés` → `23`, `cero` → `0`, `mil` → `1000`, `siete cinco tres mil` → ambiguo y `hola` → no reconocido.
- [ ] El CI reconocido llena el campo editable y no dispara la verificación automáticamente.
- [ ] Si se dicta y luego se edita un dígito, el intento se registra con `method = 'manual'`; si no se edita, con `'voice'`.
- [ ] «Verificar acceso» está deshabilitado con menos de 3 dígitos o mientras hay una verificación en curso; Enter envía cuando es válido.
- [ ] El resultado permitido muestra verde, «ACCESO PERMITIDO», nombre, foto o iniciales, CI enmascarado, plan, vencimiento y hora.
- [ ] El resultado denegado muestra rojo, «ACCESO DENEGADO», el mensaje exacto del código y el nombre cuando existe.
- [ ] El resultado se cierra solo a los 8 s con cuenta atrás y también con «Nuevo ingreso»; Esc lo cierra y el foco vuelve al campo.
- [ ] Un error de red o del RPC muestra un toast, no muestra decisión y conserva el CI escrito.
- [ ] La pantalla no afirma que una puerta se abrió ni menciona hardware.
- [ ] `/dashboard/access-history` lista los intentos reales con paginación de 20 y filtra por rango de fechas, resultado, método y texto (nombre o CI).
- [ ] Las tarjetas del historial muestran intentos, permitidos y denegados de hoy en la zona del gimnasio.
- [ ] El historial muestra el CI enmascarado y nunca el completo.
- [ ] `/dashboard/access-control` y `/dashboard/access-history` sin sesión redirigen a `/login`.
- [ ] El sidebar muestra «Control de acceso» e «Historial de accesos» como enlaces reales para ambos roles.
- [ ] `npm run verify:access` termina en verde; `npm run lint`, `npm run typecheck` y `npm run build` terminan sin errores.

---

## Decisiones

- **Sí:** reutilizar `access_logs` y cerrar `reason` con un `CHECK`. La tabla existe, está indexada y tiene 0 filas; una tabla nueva duplicaría el modelo del `AGENTS.md` §17.
- **Sí:** códigos en `reason` y traducción en la UI. El historial filtra por valores exactos y un cambio de redacción no rompe los filtros.
- **Sí:** precedencia identidad primero. El estado del miembro es la causa más accionable; un inactivo con membresía vencida debe resolverse como inactivo.
- **Sí:** registrar todo intento, incluido `invalid_ci`, con `member_id` nulo y sin CI. Cumple «todos los intentos quedan registrados» sin almacenar el número completo.
- **Sí:** normalizar el CI a dígitos en ambos lados, con índice funcional. El dictado y el tecleo producen espacios, puntos y guiones que no deben impedir el ingreso.
- **Sí:** enmascarar el CI en el servidor. El cliente nunca recibe el número completo, ni siquiera en la respuesta del RPC.
- **Sí:** `gym_day_bounds` para el historial. `checked_at` es `timestamptz`; calcular el inicio del día en TypeScript duplicaría la lógica de zona horaria que ya vive en SQL.
- **Sí:** no llamar a `expire_stale_memberships` en la verificación. La decisión es de lectura; normalizar estados en cada intento ocultaría el motivo real y añadiría escrituras innecesarias.
- **Sí:** sin bloqueos en `verify_access`. Dos intentos simultáneos son dos hechos y deben quedar como dos filas.
- **Sí:** historial mínimo en esta spec. Sin él los logs son invisibles; reportes, ranking y CSV siguen en la Etapa 7.
- **Sí:** pantalla completa con la Fullscreen API dentro de `/dashboard/access-control`. Respeta la ruta del `AGENTS.md` §5 sin crear un layout paralelo.
- **Sí:** el dictado solo llena el campo. La verificación siempre es un acto explícito del recepcionista.
- **Sí:** `voice` hasta la primera edición manual; después `manual`. El método describe cómo se obtuvo el CI final, no cómo empezó.
- **Sí:** autocierre a los 8 s con cuenta atrás y botón. Equilibra la fila de recepción con el tiempo de lectura del motivo.
- **Sí:** adaptador de puerta no-op, sin UI. El `AGENTS.md` §13 prohíbe simular una apertura; el punto de extensión queda aislado para el hardware futuro.
- **Sí:** parser con sintaxis borrable para probarlo con el Node nativo del proyecto. Evita añadir un runner de tests solo para una función pura.
- **No:** límite de intentos por usuario o IP. Queda como riesgo aceptado y spec futura; el acceso requiere sesión de staff.
- **No:** caché de la decisión en el cliente. Cada verificación consulta el estado real.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Web Speech API no está en todos los navegadores o requiere conexión. | Detección de soporte, fallback manual siempre visible y aviso claro; Chrome y Edge son los navegadores recomendados para recepción. |
| El proveedor del reconocimiento recibe el audio. | No se guarda audio ni se usa biometría; el micrófono solo convierte voz en texto y el usuario revisa el resultado. |
| `es-BO` no está instalado en el dispositivo. | Reintento único con `es-ES` ante `language-not-supported`; el campo sigue editable. |
| El dictado de dígitos sueltos se interpreta mal. | El parser solo rellena cuando la interpretación es única; si es ambigua deja el campo vacío y pide repetir o teclear. |
| Dos miembros con CIs que solo difieren en separadores. | El índice funcional no es único; la búsqueda usa `LIMIT 1` determinista y el caso queda documentado. Si aparece, se corrige el dato. |
| `access_logs` crece sin límite. | Índices por fecha, decisión y método; archivado o agregados en la Etapa 7. |
| Fuerza bruta de números de CI desde una cuenta de staff. | Fuera de alcance; el acceso exige sesión y el riesgo se evalúa para una spec de rate limiting. |
| Reloj del dispositivo desviado. | La pantalla usa el instante del servidor y aplica el offset al reloj local. |
| Foto de perfil externa rota o ausente. | Se muestran iniciales cuando `profile_image` no es una URL válida o falla la carga. |
| La migración con `NOT NULL`/`CHECK` falla si otro entorno tiene filas viejas. | Hoy hay 0 filas; antes de aplicar en otro entorno se mapean los motivos existentes. |

---

## Lo que **no** está en esta spec

- Torniquetes, cerraduras eléctricas, controladores físicos ni apertura real de puertas.
- Grabación de audio, identificación biométrica o verificación por voz.
- Límite de intentos, bloqueo temporal o CAPTCHA.
- Funcionamiento sin conexión y reintentos diferidos.
- Edición o borrado de `access_logs` desde la interfaz.
- Reportes de accesos, ranking de asistencias, exportación CSV y estadísticas históricas.
- Portal del miembro, autoservicio o notificaciones.

Cada uno de esos puntos, si llega, va en su propia spec.
