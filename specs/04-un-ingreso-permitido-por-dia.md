# SPEC 04 — Un ingreso permitido por miembro y día

> **Estado:** Aprroved
> **Depende de:** SPEC 03 (verificación de acceso por CI, `verify_access`, `access_logs` y pantalla de recepción)
> **Fecha:** 2026-12-01
> **Objetivo:** Impedir en el servidor un segundo ingreso permitido del mismo miembro dentro del día del gimnasio y mostrar en recepción el aviso con la hora del primer ingreso.

---

## Por qué existe esta spec

La SPEC 03 permite que un miembro con membresía vigente entre todas las veces que se
verifique su CI. La operación real del gimnasio necesita un solo ingreso permitido por
persona y por día, contado entre las 00:00 y las 23:59 de la zona horaria configurada en
`gym_config`.

Este cambio también corrige el criterio de concurrencia de la SPEC 03. Hoy dos
verificaciones simultáneas del mismo CI producen dos filas `allowed`; con la regla nueva
deben producir **un solo ingreso permitido** y una respuesta de duplicado.

> **Excepción que requiere aprobación humana:** el segundo intento del día **no se
> registra** en `access_logs`. Esa decisión se aparta del `AGENTS.md` §13 («Cada intento
> debe registrarse en `access_logs`») y de la SPEC 03. La spec queda en `Draft`; no puede
> pasar a `Approved` mientras esta excepción no esté aceptada explícitamente o hasta que
> se cambie la decisión a registrar el rechazo como `denied`/`already_checked_in`.

---

## Alcance

**Dentro:**

- Regla de un solo ingreso `allowed` por `member_id` dentro del día del gimnasio.
- Verificación del duplicado dentro de `verify_access`, después de validar identidad,
  estado del miembro, suscripción y plan.
- Bloqueo de la fila del miembro durante la verificación para que dos solicitudes
  simultáneas no creen dos ingresos permitidos.
- Nuevo motivo de respuesta `already_checked_in`.
- Nuevo campo de respuesta `first_checked_at` con la hora del primer ingreso permitido.
- Resultado a pantalla completa en rojo con el aviso, el nombre, el CI enmascarado y la
  hora del primer ingreso.
- Actualización de tipos, acción, pantalla, script `verify:access`, `README.md` e
  `IMPLEMENTATION_PLAN.md`.

**Fuera del alcance (para specs futuras):**

- Registrar el segundo intento en `access_logs` o en una tabla de duplicados.
- Permitir que un admin o recepcionista fuerce un segundo ingreso.
- Planes con múltiples ingresos diarios o excepciones por membresía.
- Cambiar la duración, el precio o la vigencia de las membresías.
- Reportes, ranking de asistencias o exportación CSV.
- Rate limiting, bloqueo por IP o protección contra fuerza bruta.
- Integración con torniquetes, cerraduras o hardware.
- Modificar el estado `Approved` de la SPEC 03.

---

## Modelo de datos

No hay tablas ni columnas nuevas. La regla se deriva de los registros `allowed` que ya
existen en `access_logs`.

### Cambios de esquema

```sql
alter table public.access_logs
  drop constraint if exists access_logs_reason_check;

alter table public.access_logs
  add constraint access_logs_reason_check check (
    reason in (
      'allowed', 'invalid_ci', 'ci_not_found', 'member_inactive',
      'membership_disabled', 'membership_pending',
      'membership_not_started', 'membership_expired', 'no_membership',
      'already_checked_in'
    )
  );

create index if not exists access_logs_member_allowed_checked_at_idx
  on public.access_logs (member_id, checked_at desc)
  where decision = 'allowed';
```

- `already_checked_in` se añade al catálogo cerrado aunque hoy no se inserte. La respuesta
  de la RPC lo usa y la interfaz necesita su etiqueta.
- El índice parcial acelera la búsqueda del primer ingreso permitido del miembro en el
  rango del día.
- La restricción `access_logs_reason_consistent` se conserva: `denied` +
  `already_checked_in` es coherente.

### Contrato de `verify_access`

La función mantiene sus argumentos y añade un campo al retorno:

| Campo | Tipo | Uso |
| --- | --- | --- |
| `decision` | `text` | `allowed` o `denied` |
| `reason` | `text` | Incluye `already_checked_in` |
| `log_id` | `uuid` | `null` cuando el intento no se registra |
| `checked_at` | `timestamptz` | Instante de esta verificación |
| `first_checked_at` | `timestamptz` | Primer ingreso permitido del día; `null` en los demás casos |
| `member_name` | `text` | Nombre del miembro, si existe |
| `member_ci_masked` | `text` | CI enmascarado; nunca el completo |
| `member_photo_url` | `text` | Foto, si existe |
| `membership_name` | `text` | Plan de la suscripción que cubre hoy |
| `membership_end_date` | `date` | Vencimiento de esa suscripción |

- Como cambia el tipo de retorno, la migración elimina y vuelve a crear la función con
  `drop function if exists public.verify_access(text, text)`, y restaura sus grants.
- `first_checked_at` es el `checked_at` más antiguo de una fila `allowed` del miembro
  dentro de `[start_at, end_at)` del día actual.
- Para el duplicado, `log_id` es `null`, `checked_at` es `now()` y `first_checked_at`
  tiene la hora del primer ingreso.

### Regla dentro de `verify_access`

1. Validar rol y método como en la SPEC 03.
2. Normalizar el CI y buscar al miembro con `for update` para bloquear su fila durante la
   transacción.
3. Evaluar inactividad, plan desactivado, suscripción pendiente, suscripción futura,
   vencida y ausencia de membresía con la precedencia actual. **La membresía siempre gana
   sobre el duplicado.**
4. Solo si existe una suscripción `active`, con plan `is_active`, `start_date <= hoy` y
   `end_date >= hoy`, consultar `gym_day_bounds(v_today)` y buscar el primer `allowed` del
   miembro en ese rango.
5. Si existe, devolver `decision = denied`, `reason = already_checked_in`,
   `log_id = null` y `first_checked_at = <primer allowed>`. **No insertar fila.**
6. Si no existe, devolver `allowed` e insertar exactamente una fila como hoy.
7. Los intentos denegados por cualquier otro motivo se siguen registrando como hasta
   ahora y **no consumen** el cupo diario.

---

## Plan de implementación

1. **Migración.** Crear
   `supabase/migrations/20261201120000_single_daily_access.sql` con el `CHECK` ampliado,
   el índice parcial y la nueva definición de `verify_access` (bloqueo del miembro,
   `first_checked_at`, duplicado sin inserción y grants restaurados). Aplicarla al
   proyecto remoto. Prueba manual: dos llamadas seguidas al mismo CI devuelven `allowed`
   y `already_checked_in`; la segunda no crea fila.
2. **Tipos.** Actualizar `src/types/database.ts` (`first_checked_at` y `log_id` nullable),
   `src/types/domain.ts` (`ACCESS_REASONS` y `ACCESS_REASON_LABELS` con
   `already_checked_in`) y `src/types/access.ts` (`firstCheckedAt` y `logId` nullable).
   Prueba manual: `npm run typecheck` sin errores.
3. **Acción.** En `src/actions/access.ts`, mapear `first_checked_at`, permitir `logId`
   nulo y notificar al `AccessGate` solo cuando la decisión sea `allowed` y exista
   `logId`. Prueba manual: una respuesta de duplicado no lanza error ni abre el gate.
4. **Resultado.** En `src/components/access-control/access-result.tsx`, mostrar la hora
   del primer ingreso cuando `firstCheckedAt` exista, usando `formatInstantTime` de
   `src/lib/utils/date.ts`. Prueba manual: el segundo intento muestra rojo, «ACCESO
   DENEGADO», «El miembro ya se registró hoy», nombre, CI enmascarado y hora del primer
   ingreso; la cuenta atrás y Esc siguen funcionando.
5. **Verificación.** Actualizar `scripts/verify-access.mjs`: el test de concurrencia usa
   un miembro nuevo y espera un `allowed` + un `already_checked_in` con una sola fila;
   el test del recepcionista usa un miembro nuevo; añadir casos de duplicado sin fila,
   hora del primer ingreso, intento denegado que no consume, precedencia de membresía,
   ingreso de ayer que no bloquea y límites del día. Prueba manual:
   `npm run verify:access`.
6. **Documentación.** Añadir la regla y la excepción de auditoría a `README.md`, y anotar
   la SPEC 04 en `IMPLEMENTATION_PLAN.md` (Etapa 6). Prueba manual: leer las secciones y
   confirmar que describen el comportamiento real.
7. **Cierre.** Ejecutar `npm run check:spoken-ci`, `npm run lint`, `npm run typecheck`,
   `npm run build` y `npm run verify:access`. No avanzar si alguno falla.

---

## Criterios de aceptación

- [ ] El primer intento de un miembro activo con suscripción vigente y plan activo
      devuelve `allowed`, inserta una fila `allowed` y devuelve `log_id` no nulo.
- [ ] El segundo intento del mismo miembro dentro del día del gimnasio devuelve
      `denied`/`already_checked_in` y `log_id = null`.
- [ ] El segundo intento **no inserta** ninguna fila nueva en `access_logs`.
- [ ] La respuesta de duplicado devuelve `first_checked_at` igual al `checked_at` del
      primer ingreso permitido del día.
- [ ] La respuesta de duplicado devuelve `checked_at` reciente, correspondiente a esta
      verificación.
- [ ] La respuesta de duplicado conserva nombre, CI enmascarado, foto, plan y
      vencimiento del miembro.
- [ ] Un intento denegado por membresía vencida o inactiva **no consume** el cupo: si
      luego se corrige la membresía, el siguiente intento puede ser `allowed`.
- [ ] Si el miembro ya ingresó hoy pero su membresía está vencida, inactiva, desactivada,
      pendiente o todavía no vigente, el motivo mostrado es el de la membresía, no
      `already_checked_in`.
- [ ] Un ingreso `allowed` de ayer no bloquea el ingreso de hoy.
- [ ] Un ingreso `allowed` registrado antes del despliegue, dentro del día actual, sí
      bloquea el segundo intento.
- [ ] Un `allowed` exactamente en el inicio del día cuenta; uno exactamente en el inicio
      del día siguiente no cuenta para el día actual.
- [ ] Dos verificaciones simultáneas de un miembro nuevo con membresía válida producen
      exactamente un `allowed`, un `already_checked_in` y una sola fila `allowed`.
- [ ] La fila del miembro se bloquea durante la verificación y no se producen
      interbloqueos en las pruebas de concurrencia.
- [ ] `already_checked_in` está en el catálogo de `access_logs_reason_check`; un motivo
      fuera del catálogo sigue siendo rechazado.
- [ ] La pantalla de duplicado es roja, muestra «ACCESO DENEGADO», el mensaje exacto
      «El miembro ya se registró hoy», el nombre, el CI enmascarado y la hora del primer
      ingreso.
- [ ] La pantalla de duplicado mantiene la cuenta atrás de 8 segundos, el botón «Nuevo
      ingreso» y el cierre con Esc.
- [ ] Ni el admin ni el recepcionista pueden forzar un segundo ingreso; ambos reciben
      `already_checked_in`.
- [ ] El historial de accesos no muestra filas de duplicados porque no se registran; los
      contadores de hoy no cambian tras un duplicado.
- [ ] `verify:access` cubre los casos anteriores y termina en verde.
- [ ] `npm run check:spoken-ci`, `npm run lint`, `npm run typecheck` y `npm run build`
      terminan sin errores.

---

## Decisiones

- **Sí:** solo un `allowed` consume el cupo diario. Un intento denegado no debe impedir
  que el miembro corrija su situación y vuelva a intentar el mismo día.
- **Sí:** la membresía se evalúa antes que el duplicado. Nunca se oculta un problema real
  de membresía con el mensaje «ya se registró».
- **Sí:** el duplicado se detecta con `gym_day_bounds(v_today)`, la misma función que usa
  el historial. Evita duplicar la lógica de zona horaria en TypeScript o en SQL.
- **Sí:** bloquear la fila del miembro con `for update`. Serializa las verificaciones del
  mismo miembro sin añadir columnas ni un índice único que dependa de la zona horaria.
- **Sí:** contar los `allowed` que ya existen hoy, incluidos los anteriores al
  despliegue. La regla debe valer desde el primer intento posterior a la migración.
- **Sí:** añadir `first_checked_at` al retorno. La pantalla necesita la hora del primer
  ingreso y no debe reutilizar `checked_at` con dos significados.
- **Sí:** usar el mismo resultado a pantalla completa de la SPEC 03, en rojo. Es el
  patrón de recepción y permite mostrar nombre, CI y hora sin un toast efímero.
- **Sí:** añadir `already_checked_in` al `CHECK` y a las etiquetas aunque hoy no se
  inserte. Mantiene el catálogo cerrado y deja la puerta abierta a registrar el rechazo
  en una spec futura.
- **No:** registrar el segundo intento en `access_logs`. Decisión explícita del usuario;
  se aparta de `AGENTS.md` §13 y de la SPEC 03. Consecuencia: el duplicado no aparece en
  el historial ni en los contadores de denegados. Requiere aceptación humana al aprobar
  la spec.
- **No:** una tabla nueva de duplicados. Añade complejidad y duplica el modelo sin que el
  usuario la haya pedido.
- **No:** permitir que un admin fuerce el ingreso. La regla es para todos y no se añade
  una excepción auditada.
- **No:** un índice único sobre el día. La expresión depende de `gym_config.timezone` y
  no es inmutable; el bloqueo de la fila resuelve la concurrencia sin ese coste.
- **Sí:** esta spec reemplaza el criterio de la SPEC 03 que esperaba dos filas en dos
  verificaciones simultáneas. Para `allowed`, ahora debe quedar una sola fila.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El duplicado no se registra y no hay auditoría de reintentos. | Decisión explícita documentada; si se necesita visibilidad, una spec futura puede registrar `denied`/`already_checked_in` sin cambiar la regla de ingreso. |
| El bloqueo de la fila del miembro puede retrasar verificaciones simultáneas del mismo CI. | El bloqueo dura una transacción corta y solo afecta al mismo miembro; los demás miembros no se bloquean. |
| Un cambio de zona horaria a mitad del día mueve el inicio y el fin del día. | Se usa la zona configurada en `gym_config`; el cambio es una operación administrativa poco frecuente y queda documentado. |
| Los `allowed` existentes antes del despliegue bloquean de inmediato a quienes ya entraron hoy. | Es el comportamiento esperado y se documenta en el `README.md`; no se borran datos. |
| `drop function` puede dejar la RPC sin grants si la migración falla a mitad. | La migración recrea la función, el comentario y los grants en el mismo archivo; se verifica con `verify:access` antes de cerrar. |
| Un `service_role` o una inserción manual puede crear un `allowed` fuera de la RPC. | La aplicación solo escribe por `verify_access`; las pruebas usan `service_role` y limpian sus fixtures. |
| El motivo `already_checked_in` existe en el catálogo pero nunca se almacena. | Se documenta como motivo de respuesta; si en el futuro se registra, la migración ya lo admite. |
| El historial no muestra el duplicado y un recepcionista podría pensar que no hubo intento. | La pantalla de recepción muestra el aviso en el momento; el historial refleja solo los intentos registrados, como se decide en esta spec. |

---

## Lo que **no** está en esta spec

- Registrar el segundo intento en `access_logs` o en otra tabla.
- Una acción de excepción para admin o recepcionista.
- Planes con más de un ingreso diario.
- Reportes, ranking de asistencias o exportación CSV.
- Rate limiting o bloqueo por IP.
- Torniquetes, cerraduras eléctricas o hardware.
- Cambios en la vigencia, el precio o la duración de las membresías.
- Cambios al estado `Approved` de la SPEC 03.

Cada uno de esos puntos, si llega, se trata en su propia spec.
