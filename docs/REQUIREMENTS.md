# Requisitos funcionales — Fit IA

## 1. Propósito del sistema

Fit IA es un sistema web para administrar la operación de un gimnasio y verificar el ingreso de sus miembros. Debe permitir gestionar personas, planes, sesiones de clases, reservas, pagos manuales y accesos, con permisos diferenciados y persistencia real en Supabase.

Este documento consolida el alcance funcional planteado en el prompt maestro original. Para conocer qué está implementado actualmente, consulta el apartado **Estado de implementación** y el `README.md`. Una función descrita como requisito no debe considerarse terminada hasta que exista implementación y verificación.

## 2. Alcance y exclusiones

### Incluido

- Administración de miembros.
- Catálogo de membresías y suscripciones por miembro.
- Clases, sesiones y reservas.
- Registro manual de pagos y renovaciones.
- Verificación de acceso por CI escrito o dictado por voz.
- Historial de intentos de acceso.
- Administración de usuarios, roles y configuración del gimnasio.
- Dashboard, estadísticas y reportes.

### Fuera del alcance

- Integraciones con WhatsApp, Twilio, OpenAI, chatbots o mensajería.
- Pasarelas de pago, checkout, cobro online o procesamiento automático de tarjetas.
- Identificación biométrica de voz.
- Apertura de torniquetes, cerraduras u otro hardware sin integración física implementada y probada.

## 3. Usuarios y permisos

### Administrador (`admin`)

Acceso completo a los módulos del sistema. Puede administrar usuarios, configuración, miembros, membresías, clases, reservas, pagos, accesos y reportes.

### Recepcionista (`receptionist`)

Puede:

- Consultar, registrar y editar miembros.
- Consultar membresías.
- Consultar clases y reservas.
- Registrar pagos manuales conforme a las reglas del módulo.
- Utilizar la pantalla de control de acceso.
- Consultar el historial de ingresos.

No puede:

- Administrar usuarios ni asignar roles.
- Cambiar su propio rol.
- Modificar configuración crítica.
- Ejecutar operaciones exclusivas del administrador, como administrar el catálogo de clases cuando así lo establece la implementación documentada.

### Reglas de autorización

- Los roles se asignan desde un contexto confiable de servidor; el usuario no elige su propio rol.
- La autorización se comprueba en el servidor y en RLS, no solo en la interfaz.
- El primer administrador se crea mediante el procedimiento documentado en el README, usando `service_role` solo desde un script de servidor/local.
- Las cuentas de recepcionista se administran desde el panel cuando ese módulo esté implementado.

## 4. Mapa funcional y rutas objetivo

| Ruta | Módulo | Acceso previsto |
| --- | --- | --- |
| `/` | Landing page | Público |
| `/login` | Inicio de sesión | Público |
| `/forgot-password` | Solicitud de recuperación | Público |
| `/reset-password` | Cambio de contraseña | Sesión de recuperación |
| `/dashboard` | Dashboard | Admin y recepcionista |
| `/dashboard/members` | Miembros | Admin y recepcionista |
| `/dashboard/members/[id]` | Perfil del miembro | Admin y recepcionista |
| `/dashboard/memberships` | Planes de membresía | Consulta para ambos; cambios según rol |
| `/dashboard/classes` | Clases y sesiones | Consulta para ambos; administración para admin |
| `/dashboard/bookings` | Reservas | Admin y recepcionista |
| `/dashboard/payments` | Pagos | Según permisos de staff definidos para el módulo |
| `/dashboard/access-control` | Control de acceso | Admin y recepcionista |
| `/dashboard/access-history` | Historial de accesos | Admin y recepcionista |
| `/dashboard/reports` | Reportes | Según permisos definidos para el módulo |
| `/dashboard/users` | Usuarios | Solo admin |
| `/dashboard/settings` | Configuración | Solo admin |

La existencia de una ruta objetivo no implica que ya esté implementada. La lista de rutas realmente disponibles se mantiene en `README.md`.

## 5. Dashboard

Mostrar estadísticas reales procedentes de Supabase:

- Total de miembros y miembros activos.
- Membresías vencidas y próximas a vencer.
- Ingresos del día y del mes, contando únicamente pagos confirmados.
- Clases programadas para hoy.
- Ingresos registrados al gimnasio durante el día.

Gráficos previstos:

- Evolución de miembros.
- Ingresos mensuales.
- Distribución de membresías.
- Miembros activos frente a vencidos.
- Asistencia al gimnasio.

Actividad reciente: últimos miembros, pagos, próximos vencimientos, últimos accesos y próximas clases. Los indicadores no deben construirse con datos ficticios en el entorno conectado.

## 6. Miembros

### Listado

Columnas previstas: nombre completo, CI, teléfono, correo, membresía actual, fecha de inicio, fecha de vencimiento, estado y acciones.

Funciones:

- Alta, edición, consulta de perfil y desactivación.
- Búsqueda por nombre, CI y teléfono.
- Filtros por estado y membresía.
- Paginación.

Reglas:

- El CI es obligatorio, único y se almacena como `text` para conservar ceros iniciales.
- El perfil debe reunir fotografía, datos de contacto, estado, membresía vigente, historial de membresías, pagos, accesos y reservas.
- La baja lógica o desactivación no debe borrar el historial relacionado.

## 7. Membresías y suscripciones

El catálogo de planes debe mostrar nombre, precio en bolivianos, duración en días, beneficios, cantidad de miembros asociados y estado.

Funciones:

- Crear, editar, activar y desactivar planes.
- Eliminar un plan solo si las relaciones y reglas de integridad lo permiten.
- Consultar miembros asociados.

Reglas:

- Un plan desactivado no puede asignarse ni renovarse.
- Un plan desactivado no puede autorizar un acceso.
- El historial de suscripciones de un miembro se conserva.
- Guardar el precio pagado en la suscripción para conservar el importe histórico aunque el precio del plan cambie posteriormente.

## 8. Clases y reservas

### Clases y sesiones

El catálogo de clases contiene nombre, instructor, duración y estado. Las sesiones incluyen clase, fecha, hora de inicio, capacidad y estado.

Calendario previsto: vistas de día, semana y mes; cada evento debe permitir consultar cupos, participantes y acciones permitidas.

### Reservas

Una reserva relaciona un miembro con una sesión concreta. Estados previstos: `confirmed`, `cancelled` y `attended`.

Reglas de negocio:

- Reservar únicamente sesiones `scheduled` de clases activas que todavía no hayan comenzado.
- El miembro debe tener una suscripción `active`, asociada a un plan activo y vigente según las fechas y la zona horaria del gimnasio.
- No permitir reservas duplicadas para el mismo miembro y sesión.
- El cupo ocupado cuenta las reservas que no estén canceladas.
- Cancelar una reserva libera el cupo; reactivar una reserva debe respetar la unicidad.
- No permitir que la capacidad quede por debajo de las reservas ocupadas.
- Las sesiones canceladas o completadas son terminales, de acuerdo con las reglas implementadas.
- La asistencia se marca solo cuando la sesión es de hoy o anterior, y su reversión debe respetar la ventana definida por el negocio.
- La comprobación y escritura del cupo deben ser atómicas para evitar sobreventa ante solicitudes simultáneas.

### Comportamiento confirmado en el README

La etapa de clases y reservas está implementada. El README documenta calendario, listado, operaciones y funciones RPC que protegen las escrituras. Consulta `README.md` y `docs/TESTING.md` para los comandos de verificación existentes.

## 9. Pagos manuales y renovaciones

No se procesa dinero dentro de la aplicación. El personal registra pagos recibidos por medios externos.

Métodos admitidos:

- Efectivo (`cash`).
- Transferencia (`transfer`).
- POS físico (`pos`).

Estados previstos: `paid` y `pending`.

Funciones:

- Registrar y consultar pagos.
- Editar registros según permisos y controles de auditoría.
- Confirmar pagos pendientes.
- Filtrar por fecha, miembro y método.
- Emitir comprobante imprimible.
- Consultar ingresos diarios y mensuales.

Reglas de renovación:

1. Un pago `pending` no activa ni renueva una suscripción.
2. Un pago confirmado puede activar o renovar una suscripción.
3. Se conserva el historial previo.
4. Si la suscripción vigente termina después de la fecha actual, la nueva comienza al día siguiente de su vencimiento, sin perder días pagados.
5. Si no hay suscripción vigente, la nueva comienza en la fecha local actual.
6. El vencimiento se calcula a partir de la duración del plan.
7. Una misma confirmación de pago no puede generar más de una renovación.
8. La operación debe ser atómica en PostgreSQL/RPC o transacción equivalente.

Los importes se muestran en bolivianos (`Bs`) y se almacenan con tipo numérico decimal (`numeric`).

## 10. Control de acceso por CI dictado o escrito

### Experiencia de recepción

La pantalla debe mostrar el nombre del gimnasio, fecha y hora, control grande de micrófono, instrucción para dictar el CI, campo editable con el CI reconocido, botón de verificación y alternativa manual.

### Dictado de voz

- Utilizar Web Speech API cuando el navegador sea compatible.
- Preferir `es-BO`; permitir `es-ES` como alternativa.
- Convertir palabras numéricas españolas a dígitos solo cuando la interpretación sea inequívoca.
- Mostrar el resultado en un campo editable para que se revise antes de verificar.
- Si el navegador no soporta la API o no concede permiso, permitir ingreso manual.
- La voz solo convierte dictado a texto: no autentica a la persona ni autoriza automáticamente el ingreso.
- No guardar audio ni crear perfiles biométricos de voz.

### Criterios de autorización

El backend consulta el miembro por CI y solo permite el acceso si:

1. El miembro existe y está activo.
2. Existe una suscripción vigente.
3. La fecha local está dentro del intervalo de inicio y vencimiento, incluidos ambos extremos.
4. El plan asociado está activo.
5. La suscripción tiene estado `active`.

La hora de negocio debe calcularse usando la zona horaria del gimnasio, inicialmente `America/La_Paz`.

### Respuesta visual

Acceso permitido: indicador verde, mensaje claro, nombre, fotografía si existe, CI parcialmente oculto, plan, vencimiento y hora.

Acceso denegado: indicador rojo, mensaje claro, nombre si se encontró y motivo de rechazo.

Motivos previstos: CI no registrado, miembro inactivo, suscripción inexistente, pendiente, todavía no vigente o vencida, y plan desactivado.

### Registro de intentos

Cada intento se registra en `access_logs` con miembro cuando exista, decisión (`allowed`/`denied`), motivo, fecha/hora, método (`voice`/`manual`) y usuario responsable cuando aplique.

No almacenar el CI completo. Si no existe el miembro, registrar el intento sin conservar el número dictado.

La decisión se toma en backend mediante función RPC u operación protegida equivalente. El cliente no puede enviar ni modificar el resultado de autorización.

### Hardware futuro

Mantener el módulo desacoplado para una futura integración con torniquetes, cerraduras o controladores, pero no simular que un dispositivo físico se accionó.

## 11. Historial de accesos

Mostrar miembro, CI parcialmente oculto cuando corresponda, fecha, hora, resultado, motivo, método y usuario responsable.

Filtros: fecha, miembro, resultado y método.

Estadísticas: accesos permitidos del día, denegados, total de intentos y miembros con más asistencias.

## 12. Configuración del gimnasio

Campos previstos: nombre, dirección, teléfono, correo, zona horaria, hora de apertura y hora de cierre.

Zona horaria inicial: `America/La_Paz`. La configuración puede modificarse desde el panel de administrador.

## 13. Reportes

Reportes previstos:

1. Miembros registrados y activos.
2. Membresías vencidas.
3. Renovaciones.
4. Ingresos económicos.
5. Pagos por método.
6. Clases realizadas.
7. Reservas y asistencia a clases.
8. Ingresos al gimnasio.
9. Intentos de acceso denegados.

Permitir filtros por fechas, visualización en tablas/gráficos y exportación CSV cuando corresponda. Los ingresos económicos se calculan solo con pagos confirmados.

## 14. Estado de implementación según el README fuente

Este estado refleja la documentación aportada para esta reorganización; debe actualizarse después de verificar el repositorio real.

| Área | Estado documentado |
| --- | --- |
| Landing, shell del panel y dashboard | Implementados |
| Supabase Auth, login, roles, RLS y protección de rutas | Implementados y probados según README |
| CRUD de miembros | Implementado |
| Catálogo de membresías | Implementado |
| Clases, sesiones y reservas | Implementados en la Etapa 4 |
| Recuperación de contraseña por correo | Flujo implementado; configuración SMTP pendiente para entrega real de correos |
| Pagos manuales y renovaciones | Pendiente según el plan descrito en el AGENTS original |
| Control de acceso por dictado de CI e historial | Pendiente |
| Reportes y configuración completa | Pendiente |
| Administración de usuarios/recepcionistas desde el panel | Pendiente según el README fuente |

No marques una fila como completada únicamente porque exista una ruta, un componente o una migración. Verifica operación, persistencia, autorización y pruebas relevantes.
