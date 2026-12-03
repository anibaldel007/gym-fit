# SPEC 05 — Reportes y exportación CSV

> **Estado:** Approved
> **Depende de:** SPEC 02 (pagos confirmados y renovaciones), SPEC 03 (`access_logs`, `verify_access` y `gym_day_bounds`) y SPEC 04 (un ingreso permitido por día)
> **Fecha:** 2026-12-02
> **Objetivo:** Implementar los 11 reportes del contrato sobre datos reales de Supabase, con rango de fechas, tablas, gráficos y exportación CSV protegida por el rol de administrador.

---

## Por qué existe esta spec

La Etapa 7 del `IMPLEMENTATION_PLAN.md` exige reportes calculados con datos reales, pero hoy
`/dashboard/reports` no existe: el sidebar lo muestra como «Etapa 7» deshabilitado y solo el
dashboard tiene métricas parciales. Además, las cifras operativas no pueden depender de lo que
el navegador calcule ni de pagos pendientes: el contrato pide ingresos solo con pagos
confirmados y accesos derivados de `access_logs`, que desde la SPEC 04 registra un único
ingreso permitido por miembro y día.

Esta spec cubre **solo reportes**. La configuración del gimnasio (SPEC 06) y la gestión de
usuarios (SPEC 07) se especifican por separado, como se acordó al partir la Etapa 7.

---

## Alcance

**Dentro:**

- Ruta `/dashboard/reports`, accesible solo para `admin`, con selector de reporte
  (`?report=<slug>`), rango de fechas compartido (`?from=&to=`) y estado vacío por reporte.
- Los 11 reportes del `AGENTS.md` §16, con las definiciones de la sección «Definiciones».
- Métricas resumidas, tabla (máximo 100 filas visibles) y gráfico cuando corresponda.
- Ranking top 10 de miembros con más ingresos y promedio diario dentro del reporte 10.
- Exportación CSV por reporte en `/api/reports/[report]/export?from=&to=`, solo admin,
  UTF-8 con BOM, separador `;`, decimal con coma y protección contra inyección de fórmulas.
- Rango por defecto de 30 días, máximo de 366 y validación Zod compartida entre página y CSV.
- Migración de índices de apoyo para los filtros de reportes.
- Script `scripts/verify-reports.mjs` con fixtures propios y limpieza, y documentación en
  `README.md` e `IMPLEMENTATION_PLAN.md`.

**Fuera del alcance (para specs futuras):**

- Configuración del gimnasio (SPEC 06) y gestión de usuarios (SPEC 07).
- Reportes para recepcionistas o reportes personalizados por rol.
- Reportes guardados, programados, favoritos o envío por correo/WhatsApp.
- Exportación a PDF, Excel nativo o imagen de los gráficos.
- Comparativas interanuales, proyecciones o presupuestos.
- Paginación en servidor de las tablas de reportes.
- Agregados mediante funciones RPC o vistas materializadas.
- Cambios de RLS, grants o del modelo de datos; solo se añaden índices.
- Reportes sobre pagos pendientes como si fueran ingresos.

---

## Modelo de datos

No hay tablas ni columnas nuevas. Los reportes se calculan sobre las tablas existentes y
respetan las reglas de las specs 02–04.

### Fuentes y filtros por reporte

| # | Reporte (`slug`) | Fuente | Filtro de negocio |
| --- | --- | --- | --- |
| 1 | Miembros registrados (`registered-members`) | `members` | `created_at` dentro del rango |
| 2 | Miembros activos (`active-members`) | `members`, `member_memberships`, `memberships` | Corte en `to`: miembro `active` + suscripción `active` + plan `is_active` + fechas cubren `to` |
| 3 | Membresías vencidas (`expired-memberships`) | `member_memberships`, `memberships`, `members` | `end_date` en el rango y `< hoy`; estados `active` o `expired`; nunca `cancelled` |
| 4 | Renovaciones (`renewals`) | `member_memberships`, `memberships`, `members` | Filas creadas en el rango por un miembro con una membresía anterior (`created_at` menor) |
| 5 | Ingresos económicos (`revenue`) | `payments`, `members` | `status = 'paid'` y `payment_date` en el rango |
| 6 | Pagos por método (`payments-by-method`) | `payments` | Igual que 5, agrupado por `method` |
| 7 | Clases realizadas (`completed-classes`) | `class_sessions`, `classes`, `bookings` | `session_date` en el rango y `status = 'completed'` |
| 8 | Reservas (`bookings`) | `bookings`, `class_sessions`, `classes`, `members` | Sesión con `session_date` en el rango; todos los estados |
| 9 | Asistencia a clases (`class-attendance`) | `bookings`, `class_sessions`, `classes` | Sesiones del rango con `status <> 'cancelled'` y `session_date <= hoy` |
| 10 | Ingresos al gimnasio (`gym-entries`) | `access_logs`, `members`, `gym_users` | `decision = 'allowed'` y `checked_at` dentro del rango |
| 11 | Intentos denegados (`denied-access`) | `access_logs`, `members`, `gym_users` | `decision = 'denied'` y `checked_at` dentro del rango |

### Definiciones

- **1. Miembros registrados:** altas del período. Columnas: miembro, CI, teléfono, fecha de
  alta y estado. Serie temporal de altas.
- **2. Miembros activos:** fotografía al día `to` (no un flujo del período). Solo cuentan
  miembros `active` con una suscripción `active` de un plan `is_active` cuyas fechas cubren
  `to`. Columnas: miembro, CI, plan, inicio, vencimiento y días restantes. Distribución por plan.
- **3. Membresías vencidas:** suscripciones cuyo `end_date` cae en el rango y ya pasó. Se
  incluyen las filas todavía en `active` que `expire_stale_memberships` no ha normalizado;
  se excluyen `cancelled` y `pending`. Columnas: miembro, CI, plan, inicio, vencimiento y
  estado. Distribución por plan.
- **4. Renovaciones:** una fila de `member_memberships` cuenta como renovación solo si el
  miembro ya tenía otra membresía registrada antes (`created_at` estrictamente menor). El alta
  inicial no cuenta. Columnas: miembro, CI, plan, fecha de registro, inicio, vencimiento y
  monto (`price_at_purchase`). Serie temporal.
- **5. Ingresos económicos:** solo `paid`, por `payment_date`. Métricas: total en Bs, cantidad
  de pagos y ticket promedio. Columnas: fecha, miembro, CI, concepto, método, comprobante,
  monto y usuario que registró. Serie temporal del monto.
- **6. Pagos por método:** solo `paid`; agrupa por `cash`, `transfer` y `pos` con cantidad,
  total y porcentaje del total del rango. Distribución por método.
- **7. Clases realizadas:** sesiones marcadas `completed` por el staff (la RPC impide marcar
  como completada una sesión futura). Columnas: clase, instructor, fecha, hora, capacidad,
  reservas (`confirmed + attended`) y asistieron. Sin gráfico.
- **8. Reservas:** reservas cuya sesión pertenece al rango, en cualquier estado. Métricas por
  estado (`confirmed`, `cancelled`, `attended`). Columnas: miembro, CI, clase, instructor,
  fecha, hora y estado. Sin gráfico.
- **9. Asistencia a clases:** sesiones no canceladas y ya ocurridas (`session_date <= hoy`).
  Tasa = `attended / (attended + confirmed)`; las canceladas no entran. Columnas por clase:
  instructor, sesiones, reservas, asistieron y tasa. Nota visible: las sesiones de hoy aún no
  asistidas cuentan como confirmadas.
- **10. Ingresos al gimnasio:** un `allowed` por miembro y día (SPEC 04). Métricas: total de
  ingresos, promedio diario y día con más ingresos. Serie diaria/mensual, ranking top 10 por
  cantidad de ingresos (desempate alfabético) con CI enmascarado y último ingreso, y tabla de
  ingresos: miembro, CI enmascarado, fecha, hora, método y usuario.
- **11. Intentos denegados:** todos los `denied` registrados. Métricas: total, motivo más
  frecuente y miembros distintos afectados. Distribución por motivo y tabla: fecha, hora,
  miembro (si existe), CI enmascarado, motivo, método y usuario. `already_checked_in` no
  aparece porque la SPEC 04 decidió no registrarlo.

### Rango de fechas

- Por defecto: `from = hoy - 29` y `to = hoy`, en la zona horaria de `gym_config`.
- `from` y `to` son inclusivos. Se exige `from <= to` y un máximo de 366 días.
- Columnas `date` (`payment_date`, `end_date`, `session_date`): comparación ISO directa.
- Columnas `timestamptz` (`members.created_at`, `access_logs.checked_at`): se convierten con
  `gym_day_bounds(from).start_at` y `gym_day_bounds(to).end_at`, igual que el historial.
- Series temporales: por día si el rango tiene 31 días o menos; por mes si es mayor.
- Un rango inválido, invertido o mayor a 366 días devuelve error de validación y la página
  vuelve al rango por defecto. El CSV responde `400`.

### Contrato de datos

```ts
// src/types/reports.ts
export const REPORT_SLUGS = [
  "registered-members", "active-members", "expired-memberships", "renewals",
  "revenue", "payments-by-method", "completed-classes", "bookings",
  "class-attendance", "gym-entries", "denied-access",
] as const;
export type ReportSlug = (typeof REPORT_SLUGS)[number];

export type ReportColumnFormat =
  | "text" | "integer" | "currency" | "date" | "datetime" | "percent";

export type ReportColumn = {
  key: string;
  label: string;
  format?: ReportColumnFormat;
  align?: "left" | "right";
};

export type ReportCell = string | number | null;
export type ReportRow = Record<string, ReportCell>;

export type ReportTable = {
  columns: ReportColumn[];
  rows: ReportRow[];
  total: number; // filas que coinciden, aunque la tabla muestre 100
};

export type ReportMetric = { label: string; value: string; hint?: string };
export type ReportSeriesPoint = { bucket: string; value: number };
export type ReportSlice = { label: string; value: number };

export type ReportData = {
  slug: ReportSlug;
  title: string;
  description: string;
  metrics: ReportMetric[];
  table: ReportTable;
  series?: ReportSeriesPoint[];
  distribution?: ReportSlice[];
  ranking?: ReportTable;
  seriesFormat?: "currency" | "integer";
  distributionFormat?: "currency" | "integer";
};
```

- `ReportCell` guarda valores crudos: las fechas ISO y los montos numéricos se formatean en la
  tabla y en el CSV a partir de `format`. Nunca se guarda HTML.
- `table.total` es el total real; `table.rows` se recorta a 100 en la página y no se recorta
  en el CSV (hasta el tope de 20.000 filas de origen).

### Contrato del CSV

- Ruta: `GET /api/reports/[report]/export?from=&to=`.
- `report` debe pertenecer a `REPORT_SLUGS`; si no, `400`.
- Sesión: sin sesión `401`; sin perfil o rol distinto de `admin` `403`.
- Rango: mismo esquema Zod que la página; inválido o mayor a 366 días, `400` con JSON.
- Formato: BOM UTF-8, fin de línea `\r\n`, separador `;`, encabezados en español.
- Fechas `dd/mm/aaaa`, horas `HH:MM`, montos con coma decimal y sin símbolo (`1234,50`).
- Celdas con `;`, comillas o saltos de línea entre comillas dobles; comillas internas
  duplicadas. Celdas que empiezan con `=`, `+`, `-`, `@`, tabulador o retorno se prefijan con
  `'` para evitar fórmulas.
- Cabeceras: `Content-Type: text/csv; charset=utf-8`,
  `Content-Disposition: attachment; filename="reporte-<slug>-<from>_<to>.csv"` y
  `Cache-Control: no-store`.
- Tope de 20.000 filas de origen por exportación. Si se supera, `400` con el mensaje
  «Acota el rango de fechas: el reporte supera las 20.000 filas». La página deshabilita el
  botón cuando conoce ese exceso.

### Migración de índices

`supabase/migrations/20261202120000_report_indexes.sql`:

```sql
create index if not exists members_created_at_idx
  on public.members (created_at desc);

create index if not exists member_memberships_created_at_idx
  on public.member_memberships (created_at desc);

-- El índice existente de bookings es parcial (status <> 'cancelled');
-- el reporte de reservas incluye canceladas.
create index if not exists bookings_session_all_idx
  on public.bookings (class_session_id);
```

No se crean tablas, columnas, políticas ni grants nuevos.

---

## Plan de implementación

1. **Migración de índices.** Crear `20261202120000_report_indexes.sql` con los tres índices y
   aplicarla al proyecto remoto. Prueba manual: los reportes 1, 4 y 8 responden sin error y
   `npm run verify:reports` puede consultar los rangos.
2. **Tipos y validaciones.** Crear `src/types/reports.ts` (contrato anterior) y
   `src/lib/validations/report.ts` con `reportSlugSchema`, `reportRangeSchema` (ISO, orden,
   máximo 366 días) y `resolveReportRange(raw, timezone)` que aplica el rango por defecto.
   Prueba manual: `npm run typecheck` sin errores.
3. **Agregadores puros.** Crear `src/lib/reports/aggregate.ts` (una función por reporte sobre
   filas crudas, sin `server-only`, sin alias `@/` y con sintaxis borrable) y
   `src/lib/reports/csv.ts` (serializador con BOM, `;`, comillas, decimal coma y anti-fórmulas).
   Deben poder importarse desde un script `.mjs` con el type stripping de Node.
   Prueba manual: `node -e "import('./src/lib/reports/csv.ts').then(...)"` genera un CSV
   mínimo correcto.
4. **Servicio de datos.** Crear `src/services/reports.ts` con `getReportData(slug, range,
   { rowLimit })`, un `fetchAllRows` paginado en lotes de 1.000 hasta 20.000 filas y el error
   `ReportTooLargeError`. Cada reporte consulta solo sus tablas, aplica los filtros de la
   tabla «Fuentes y filtros» y delega el cálculo en los agregadores. Prueba manual: con datos
   reales, el reporte 5 coincide con la suma de pagos `paid` del rango.
5. **Página y componentes.** Crear `src/app/(dashboard)/dashboard/reports/page.tsx`
   (`requireAdmin`, `connection()`, `metadata`), `loading.tsx` con skeletons y los componentes
   `report-selector`, `report-filters`, `report-metrics`, `report-table`, `report-chart` y
   `report-ranking` en `src/components/reports/`. Selector y filtros son client components que
   navegan con `router.push`. Prueba manual: cambiar de reporte y de fechas conserva el estado
   en la URL; el botón «Limpiar» vuelve al rango por defecto.
6. **Exportación CSV.** Crear `src/app/api/reports/[report]/export/route.ts` con la
   verificación de sesión y rol, la validación Zod y la respuesta CSV. Prueba manual: el
   archivo se descarga con el nombre correcto, abre en Excel es-BO con columnas separadas y
   los montos suman.
7. **Navegación y estados.** Convertir «Reportes» del sidebar en enlace real solo para admin,
   mantener «Usuarios» y «Configuración» como próximos, y cubrir vacío, error de rango
   excedido y error de carga. Prueba manual: el recepcionista no ve el enlace y, al entrar por
   URL, vuelve a `/dashboard?error=forbidden`.
8. **Verificación.** Crear `scripts/verify-reports.mjs` y el script `verify:reports` en
   `package.json`. Con `service_role` crea fixtures (miembros, planes, suscripciones, pagos
   pagados y pendientes, sesiones, reservas, `access_logs` permitidos y denegados), ejecuta
   los agregadores y el serializador CSV, comprueba cada definición y limpia lo creado.
   Prueba manual: `npm run verify:reports` termina en verde y no deja filas.
9. **Documentación y cierre.** Documentar los 11 reportes, el rango, el CSV y los permisos en
   `README.md`; anotar la SPEC 05 en la Etapa 7 del `IMPLEMENTATION_PLAN.md`. Ejecutar
   `npm run lint`, `npm run typecheck`, `npm run build` y `npm run verify:reports`. No avanzar
   si alguno falla.

---

## Criterios de aceptación

- [ ] `/dashboard/reports` exige sesión y rol `admin`; el recepcionista recibe la redirección
      a `/dashboard?error=forbidden` y no ve el enlace en el sidebar.
- [ ] El selector muestra los 11 reportes con sus nombres en español y conserva `from`/`to` al
      cambiar de reporte.
- [ ] Sin parámetros, el rango aplicado es `hoy - 29` a `hoy` en la zona horaria de `gym_config`.
- [ ] Un rango invertido, una fecha inválida o un rango de 367 días muestran error de
      validación y no ejecutan la consulta.
- [ ] Los reportes sobre `timestamptz` (1, 10 y 11) usan `gym_day_bounds`, de modo que un
      cambio de `gym_config.timezone` desplaza el inicio y el fin del día sin tocar código.
- [ ] Reporte 1: cuenta solo miembros con `created_at` en el rango y la serie usa días si el
      rango es de 31 días o menos, y meses si es mayor.
- [ ] Reporte 2: un miembro `active` sin suscripción vigente en `to` no aparece; uno con plan
      desactivado tampoco.
- [ ] Reporte 3: incluye una suscripción `active` con `end_date` pasado dentro del rango,
      excluye `cancelled` y `pending`, y no depende de que se haya ejecutado
      `expire_stale_memberships`.
- [ ] Reporte 4: la primera membresía de un miembro no cuenta como renovación; la segunda y
      siguientes creadas en el rango sí.
- [ ] Reporte 5: el total es la suma de pagos `paid` del rango; un pago `pending` no suma ni
      aparece. Con pagos de 100, 200 y 50 Bs el total es 350,00 Bs y la cantidad es 3.
- [ ] Reporte 6: la suma de los tres métodos es igual al total del reporte 5 para el mismo
      rango, y los porcentajes suman 100 % (±0,1 por redondeo).
- [ ] Reporte 7: solo aparecen sesiones `completed`; una sesión `scheduled` del rango no
      aparece.
- [ ] Reporte 8: una reserva cancelada de una sesión del rango aparece y se cuenta en su
      estado.
- [ ] Reporte 9: la tasa es `attended / (attended + confirmed)`; las sesiones canceladas y las
      futuras no entran.
- [ ] Reporte 10: el total coincide con la cantidad de `allowed` del rango, el ranking tiene
      como máximo 10 miembros ordenados por cantidad y el CI se muestra enmascarado.
- [ ] Reporte 11: el desglose por motivo suma el total de `denied` del rango y el CI se
      muestra enmascarado; `already_checked_in` no aparece porque no se almacena.
- [ ] Ningún reporte expone el CI completo en los reportes de accesos (10 y 11).
- [ ] La tabla muestra como máximo 100 filas y el aviso «Mostrando 100 de N registros»; el
      CSV del mismo rango contiene las N filas.
- [ ] El CSV tiene BOM UTF-8, separador `;`, encabezados en español, fechas `dd/mm/aaaa` y
      montos con coma decimal.
- [ ] Un valor con `;`, comillas o salto de línea se exporta entre comillas y sin romper las
      columnas.
- [ ] Un valor que empieza con `=` se exporta prefijado con `'` y no se ejecuta como fórmula.
- [ ] Sin sesión, el CSV responde `401`; con sesión de recepcionista, `403`; con un slug
      desconocido o un rango inválido, `400`.
- [ ] Con más de 20.000 filas de origen, el CSV responde `400` con el mensaje de acotar el
      rango y la página deshabilita el botón de exportación.
- [ ] Los reportes sin datos muestran un estado vacío propio y no un error.
- [ ] `npm run verify:reports` cubre las definiciones anteriores, termina en verde y limpia
      sus fixtures.
- [ ] `npm run lint`, `npm run typecheck` y `npm run build` terminan sin errores.

---

## Decisiones

- **Sí:** una sola ruta con selector `?report=`. Evita 11 páginas casi idénticas y mantiene el
  rango de fechas al cambiar de reporte.
- **Sí:** un único Route Handler `/api/reports/[report]/export`. El slug se valida contra un
  catálogo cerrado y comparte servicio, agregadores y serializador con la página.
- **Sí:** cálculo en TypeScript sobre filas obtenidas con PostgREST, como `dashboard.ts`. El
  agregado de PostgREST está deshabilitado en este proyecto y añadir 11 RPC no aporta en un
  gimnasio de este tamaño.
- **Sí:** los agregadores y el serializador CSV son puros y sin alias, para probarlos con
  `scripts/verify-reports.mjs` mediante el type stripping de Node (mismo patrón que
  `check:spoken-ci`).
- **Sí:** tope de 20.000 filas de origen por reporte y 100 filas visibles. Protege memoria y
  tiempos de carga; el CSV sigue siendo completo dentro del tope.
- **Sí:** rango por defecto de 30 días y máximo de 366. Cubre la operación mensual y anual sin
  consultas sin límite.
- **Sí:** «miembros activos» exige suscripción vigente en `to`, no solo `members.status`. Es la
  cifra útil para el gimnasio; el dashboard conserva su contador actual.
- **Sí:** «membresías vencidas» se calcula por `end_date` y no por `status`. La normalización a
  `expired` es perezosa y haría que el reporte cambiara según quién abrió el módulo.
- **Sí:** «renovaciones» exige una membresía anterior. Distingue altas de renovaciones sin
  añadir columnas.
- **Sí:** «clases realizadas» usa `status = 'completed'`. Es una acción explícita del staff y
  la RPC ya impide completar sesiones futuras.
- **Sí:** «asistencia» se mide sobre sesiones ya ocurridas y no canceladas, para no diluir la
  tasa con sesiones futuras.
- **Sí:** CSV con BOM, `;` y coma decimal. Es lo que Excel en es-BO abre correctamente con el
  separador ya elegido.
- **Sí:** prefijar `'` en celdas que empiezan con `=`, `+`, `-` o `@`. Evita inyección de
  fórmulas con nombres de miembros.
- **Sí:** enmascarar el CI en los reportes 10 y 11, igual que el historial de accesos; en los
  reportes de miembros se muestra completo porque el módulo de miembros ya lo hace.
- **Sí:** reportes solo para admin, como el sidebar y el `AGENTS.md` §6. La página y el CSV
  verifican el rol en el servidor.
- **No:** RLS específica de reportes. Los reportes se derivan de tablas que el staff ya puede
  leer; no se amplía ningún permiso y se documenta que la restricción es de aplicación.
- **No:** paginación en servidor de las tablas de reportes. El tope de 100 filas y el CSV
  cubren el caso de uso sin duplicar la lógica del historial.
- **No:** guardar reportes, programarlos o enviarlos por correo. La mensajería está prohibida
  por el `AGENTS.md`.
- **No:** reportes para recepcionistas. Si se necesitan, se define en una spec futura.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Un rango de 366 días con muchos movimientos supera las 20.000 filas. | Error explícito con mensaje para acotar fechas; el botón CSV se deshabilita cuando la página conoce el exceso. |
| El cálculo en TypeScript transfiere filas de más. | Índices de apoyo, filtros en PostgREST y columnas mínimas por consulta; el tope acota el peor caso. |
| El reporte 2 depende de la fecha de corte `to` y no del día actual. | Se documenta en la descripción del reporte y en el README; es la semántica de «fotografía al final del rango». |
| El reporte 9 incluye sesiones de hoy aún no asistidas como confirmadas. | Nota visible en la página; la tasa se entiende como avance del día. |
| La restricción de rol vive en la aplicación, no en RLS. | Página y Route Handler verifican `admin`; no se añaden permisos nuevos y el riesgo se documenta. |
| El CSV con decimal coma no es portable para scripts. | Decisión explícita: el destino es Excel es-BO. Los scripts usan los agregadores, no el CSV. |
| Un cambio de zona horaria mueve los límites de los reportes de instantes. | Se usa `gym_day_bounds`; el cambio es administrativo y queda documentado en la SPEC 06. |

---

## Lo que **no** está en esta spec

- Configuración del gimnasio y su validación (SPEC 06).
- Gestión de usuarios, roles y activación (SPEC 07).
- Reportes para recepcionistas o personalizados.
- Reportes guardados, programados o enviados por mensajería.
- Exportación a PDF o Excel nativo.
- Paginación en servidor de los reportes.
- Funciones RPC de agregación, vistas materializadas o cambios de RLS.
- Comparativas interanuales o proyecciones.
- Cambios al modelo de datos más allá de los tres índices.

Cada uno de esos puntos, si llega, se trata en su propia spec.
