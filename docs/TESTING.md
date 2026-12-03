# Pruebas y verificación — Fit IA

## 1. Objetivo

Definir cómo comprobar que los cambios funcionan de verdad: tipos, lint, build, autenticación, permisos, RLS, persistencia y reglas de negocio. La existencia de componentes no demuestra que un módulo esté terminado.

## 2. Reglas antes de probar

- Revisa los scripts reales de `package.json`; este documento refleja los scripts mencionados por el README fuente.
- Ejecuta las pruebas de integración contra un proyecto Supabase de desarrollo o pruebas, nunca contra producción.
- Confirma qué datos crean, modifican y eliminan los scripts antes de ejecutarlos.
- Usa cuentas de prueba separadas para `admin` y `receptionist` cuando la prueba requiera ambos roles.
- No guardes credenciales en Git, en logs ni en documentos compartidos.
- Si una prueba automatizada no cubre la UI, marca esa verificación como manual.

## 3. Verificaciones generales

Con las dependencias instaladas:

```bash
npm run lint
npm run typecheck
npm run build
```

Si el proyecto utiliza otro gestor de paquetes, ejecuta los comandos equivalentes respetando el lockfile. No afirmes que una comprobación pasó si no se ejecutó. Registra errores y limitaciones.

## 4. Configuración de pruebas Supabase

Completa `.env.local` con un proyecto de desarrollo. Según los scripts documentados, pueden ser necesarias:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` o `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` para preparar/limpiar fixtures de pruebas concretas; solo en ejecución local/servidor
- Credenciales de una cuenta `admin`
- Credenciales de una cuenta `receptionist` para pruebas de permisos

No uses `SUPABASE_SERVICE_ROLE_KEY` desde el navegador. No copies valores reales a este documento.

## 5. Scripts documentados en el README

### 5.1 Crear el primer administrador

```bash
npm run create-admin
```

El script solicita la contraseña de forma oculta. También acepta argumentos:

```bash
npm run create-admin -- --email admin@fitia.bo --name "Admin Fit IA"
```

El README indica que el script crea o promueve la cuenta con rol `admin`. Si se utilizan variables `ADMIN_EMAIL`, `ADMIN_NAME` y `ADMIN_PASSWORD`, elimina `ADMIN_PASSWORD` del entorno después de crear la cuenta.

### 5.2 Prueba de concurrencia de reservas

```bash
CONCURRENCY_EMAIL=admin@fitia.bo \
CONCURRENCY_PASSWORD='tu-contraseña' \
  npm run check-booking-concurrency -- --contenders 10
```

Parámetros documentados:

- `--contenders <2–50>`: número de solicitudes simultáneas; el README indica 8 por defecto.
- `--keep`: conserva los datos de prueba e imprime sus identificadores.

La prueba prepara una sesión con capacidad 1, un plan y varios miembros con suscripción vigente. Ejecuta solicitudes concurrentes a `book_class_session` y debe obtener exactamente una reserva aceptada y el resto rechazadas por capacidad completa. El script usa `SUPABASE_SERVICE_ROLE_KEY` para preparar y limpiar fixtures; la llamada a la RPC se hace con el token de la cuenta autenticada.

Si el script falla antes de limpiar, revisa los identificadores impresos y elimina únicamente los fixtures que creó el script antes de volver a ejecutarlo.

### 5.3 Verificación de clases y reservas

```bash
VERIFY_ADMIN_EMAIL=admin@fitia.bo \
VERIFY_ADMIN_PASSWORD='tu-contraseña' \
  npm run verify:classes-bookings
```

Variables opcionales documentadas:

- `VERIFY_RECEPTIONIST_EMAIL`
- `VERIFY_RECEPTIONIST_PASSWORD`
- `--base-url http://localhost:3000`
- `--keep`

La prueba verifica criterios de RPC, cupos, membresías, asistencia, cancelaciones, filtros y rechazo de escrituras directas. Puede usar `SUPABASE_SERVICE_ROLE_KEY` para crear y limpiar fixtures, pero las RPC se ejecutan con el token de usuario autenticado.

El README indica que los criterios visuales —pestañas, calendario y selección de eventos— son manuales. Si el servidor no está levantado, el criterio HTTP de `/api/class-sessions` puede omitirse.

## 6. Matriz de pruebas funcionales

Utiliza esta lista al implementar o modificar módulos. Marca cada criterio como aprobado, fallido, bloqueado o manual; no marques como aprobado un criterio no ejecutado.

### Autenticación y permisos

- [ ] Un usuario puede iniciar y cerrar sesión.
- [ ] La recuperación de contraseña genera el flujo de un solo uso y el correo llega con SMTP configurado.
- [ ] Un usuario no autenticado no accede al dashboard ni a endpoints privados.
- [ ] Un usuario no puede asignarse ni elevar su rol.
- [ ] Un recepcionista no puede administrar usuarios ni configuración crítica.
- [ ] Un recepcionista no puede ejecutar operaciones reservadas al administrador.
- [ ] La autorización se mantiene aunque se invoque directamente una Server Action, endpoint o RPC.
- [ ] RLS impide leer o modificar datos fuera de los permisos.

### Miembros y membresías

- [ ] El CI es obligatorio, único y conserva ceros iniciales.
- [ ] La búsqueda y los filtros devuelven resultados correctos.
- [ ] El perfil muestra los historiales asociados sin eliminar registros previos.
- [ ] Un plan desactivado no se asigna ni autoriza acceso.

### Clases y reservas

- [ ] Solo se reserva una sesión válida y no iniciada.
- [ ] Una membresía vencida, pendiente o asociada a un plan inactivo no permite reservar.
- [ ] No se permiten reservas duplicadas.
- [ ] Las solicitudes simultáneas no superan la capacidad.
- [ ] Cancelar libera cupo y la reactivación no duplica filas.
- [ ] No se reduce la capacidad por debajo de reservas ocupadas.
- [ ] Los cambios de estado y asistencia respetan las reglas de fechas.
- [ ] Las escrituras directas no autorizadas son rechazadas.

### Pagos y renovaciones

- [ ] Un pago pendiente no activa ni extiende la membresía.
- [ ] Un pago confirmado activa/renueva la suscripción una sola vez.
- [ ] La renovación conserva los días restantes de una suscripción vigente.
- [ ] La fecha de vencimiento corresponde a la duración del plan.
- [ ] El historial de pagos y membresías se conserva.
- [ ] Los importes negativos son rechazados y se muestran en Bs.
- [ ] Los ingresos del dashboard/reporte solo suman pagos confirmados.

### Control de acceso

- [ ] El ingreso manual funciona en navegadores compatibles y como alternativa.
- [ ] El dictado usa idioma preferido `es-BO` y puede recurrir a `es-ES`.
- [ ] El CI dictado se muestra para revisión y no autoriza automáticamente.
- [ ] Palabras numéricas ambiguas no se convierten silenciosamente.
- [ ] El backend decide el acceso y no confía en el cliente.
- [ ] Se rechaza un miembro inexistente o inactivo.
- [ ] Se rechaza una suscripción inexistente, pendiente, no vigente o vencida.
- [ ] Se rechaza un plan desactivado.
- [ ] Cada intento queda registrado con decisión, motivo, fecha, método y usuario cuando corresponda.
- [ ] `access_logs` no contiene CI completo ni grabaciones de audio.

### Reportes y configuración

- [ ] Los rangos de fecha respetan la zona horaria del gimnasio.
- [ ] Los reportes coinciden con los registros almacenados.
- [ ] Los ingresos solo incluyen pagos confirmados.
- [ ] Los archivos CSV respetan filtros y permisos.
- [ ] Solo el administrador modifica la configuración crítica.

## 7. Pruebas manuales de interfaz

Para cada módulo modificado, verificar como mínimo:

- Estado inicial, carga, vacío, éxito y error.
- Formularios: campos obligatorios, datos inválidos y errores del servidor.
- Confirmación de acciones destructivas con AlertDialog.
- Navegación, filtros, paginación y comportamiento responsive.
- Accesibilidad básica: etiquetas, foco, teclado y contraste.
- Que cada botón y enlace realice la acción anunciada.

## 8. Formato recomendado para registrar resultados

```text
Cambio/spec:
Entorno:
Cuenta/rol utilizado (sin incluir contraseña):
Comandos ejecutados:
Resultado de lint:
Resultado de typecheck:
Resultado de build:
Pruebas de integración:
Pruebas manuales:
Migraciones aplicadas:
Incidencias o criterios pendientes:
```

## 9. Seguridad de los datos de prueba

- No ejecutar pruebas destructivas en producción.
- No utilizar datos personales reales si pueden sustituirse por fixtures ficticios.
- No conservar contraseñas, tokens ni claves en salidas de terminal compartidas.
- Los scripts con opción `--keep` dejan fixtures deliberadamente; anota sus IDs y elimínalos manualmente en el entorno de prueba cuando ya no hagan falta.
