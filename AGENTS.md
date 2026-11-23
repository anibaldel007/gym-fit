# AGENTS.md / PROMPT MAESTRO – FIT IA

## 1. ROL Y OBJETIVO

Actúa como un Ingeniero de Software Senior especializado en desarrollo Full Stack, arquitectura de software, Next.js, Supabase y diseño de interfaces modernas.

Debes desarrollar una aplicación web profesional llamada **Fit IA**, un sistema integral de administración y control de acceso para gimnasios.

El sistema permitirá:
- Administrar miembros.
- Gestionar membresías y renovaciones.
- Administrar clases y reservas.
- Registrar pagos manualmente.
- Controlar el ingreso de personas mediante dictado de CI.
- Consultar historiales de acceso.
- Generar reportes y estadísticas.
- Administrar usuarios y permisos.

IMPORTANTE: No implementar integraciones con WhatsApp, Twilio, OpenAI, chatbots ni sistemas de mensajería. Tampoco implementar pagos online.

El sistema debe ser funcional, seguro, responsive y estar conectado a una base de datos real.

---

# 2. STACK TECNOLÓGICO

Utiliza las siguientes tecnologías:

### Frontend y Framework
- Next.js con App Router.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Lucide React.
- Plus Jakarta Sans.

### Backend
- Next.js Server Actions.
- Next.js Route Handlers cuando corresponda.
- Supabase PostgreSQL.
- Supabase Auth.
- Supabase Row Level Security (RLS).
- @supabase/ssr.

### Formularios y validaciones
- React Hook Form.
- Zod.
- @hookform/resolvers.

### Tablas y visualizaciones
- TanStack Table.
- Recharts.
- FullCalendar o una biblioteca compatible con React.

### Herramientas
- npm o pnpm, respetando el gestor de paquetes que ya utilice el proyecto.
- ESLint.
- Git.

Utiliza versiones estables y compatibles de las dependencias. No actualices paquetes innecesariamente si el proyecto ya tiene una configuración funcional.

---

# 3. REGLAS DE DESARROLLO

Antes de escribir código, realiza las siguientes acciones:

1. Analiza la estructura actual del proyecto.
2. Revisa package.json y las dependencias existentes.
3. Revisa si existe un archivo AGENTS.md con instrucciones adicionales.
4. Identifica los componentes y funcionalidades que ya están implementados.
5. Detecta posibles problemas de arquitectura.
6. Crea un archivo IMPLEMENTATION_PLAN.md con las etapas de desarrollo.
7. Presenta un resumen del plan y comienza la implementación.

Si el proyecto está vacío, configura Next.js desde cero.

### Reglas obligatorias

- Utiliza TypeScript de manera estricta.
- Evita utilizar any.
- Utiliza Server Components por defecto.
- Utiliza Client Components únicamente cuando sean necesarios.
- Separa componentes, hooks, servicios, validaciones y tipos.
- No mezcles consultas SQL con componentes visuales.
- Centraliza las operaciones de base de datos en servicios o funciones del servidor.
- Utiliza Zod para validar entradas.
- Utiliza Server Actions para las mutaciones cuando resulte apropiado.
- Utiliza Route Handlers para endpoints específicos.
- Implementa manejo de errores.
- Implementa estados de carga y estados vacíos.
- Utiliza notificaciones Toast.
- Utiliza AlertDialog para confirmaciones.
- Nunca utilices alert() ni confirm() del navegador.
- No expongas claves privadas en el frontend.
- No simules conexiones exitosas cuando falten credenciales.
- No utilices datos ficticios como sustituto permanente de Supabase.
- No dejes botones sin funcionalidad.
- No dupliques componentes innecesariamente.
- Para cualquier funcionalidad nueva o cambio de alcance, sigue el flujo de specs de la sección 23 (`/spec` → aprobación humana → `/spec-impl`).

No intentes implementar todo el sistema en una sola operación. Trabaja por etapas, verificando el funcionamiento de cada módulo antes de avanzar.

---

# 4. DISEÑO UI/UX

Crear una interfaz moderna con identidad visual deportiva y tecnológica.

### Paleta de colores

- Verde principal: #22c55e.
- Negro: #0f0f0f.
- Blanco: #ffffff.
- Gris oscuro: #1a1a1a.
- Gris claro para fondos.
- Colores adicionales para indicadores de estado.

### Estilo

- Profesional.
- Minimalista.
- Moderno.
- Responsive.
- Fácil de utilizar.
- Optimizado para computadoras, tablets y celulares.

Utilizar:
- Sidebar adaptable.
- Dashboard con tarjetas estadísticas.
- Tablas con búsqueda y filtros.
- Formularios con validaciones.
- Modales para crear y editar.
- Badges de estado.
- Skeleton loaders.
- Toast notifications.
- Animaciones sutiles.
- Iconografía Lucide.

El diseño debe mantener coherencia entre todos los módulos.

---

# 5. ESTRUCTURA DE LA APLICACIÓN

Crear las siguientes rutas:

- / → Landing Page.
- /login → Inicio de sesión.
- /forgot-password → Recuperación de contraseña.
- /dashboard → Panel principal.
- /dashboard/members → Miembros.
- /dashboard/memberships → Membresías.
- /dashboard/classes → Clases.
- /dashboard/bookings → Reservas.
- /dashboard/payments → Pagos.
- /dashboard/access-control → Control de acceso.
- /dashboard/access-history → Historial de accesos.
- /dashboard/reports → Reportes.
- /dashboard/users → Usuarios.
- /dashboard/settings → Configuración.

Proteger todas las rutas privadas.

Crear un layout compartido para el dashboard con Sidebar, Header y área de contenido.

---

# 6. AUTENTICACIÓN Y ROLES

Implementar Supabase Auth.

Crear dos tipos de usuarios:

### ADMINISTRADOR

Tiene acceso completo:

- Dashboard.
- Miembros.
- Membresías.
- Clases.
- Reservas.
- Pagos.
- Control de acceso.
- Historial de accesos.
- Reportes.
- Usuarios.
- Configuración.

Puede crear, editar, eliminar y administrar usuarios.

### RECEPCIONISTA

Tiene permisos limitados:

- Consultar miembros.
- Registrar miembros.
- Editar datos de miembros.
- Consultar membresías.
- Consultar clases y reservas.
- Registrar pagos manuales.
- Utilizar el control de acceso.
- Consultar el historial de ingresos.

No puede:
- Administrar usuarios.
- Modificar configuraciones críticas.
- Cambiar su propio rol.
- Acceder a operaciones exclusivas del administrador.

### Seguridad de roles

No permitir que un usuario elija su propio rol durante el registro.

La creación del primer administrador debe realizarse mediante un procedimiento seguro documentado, utilizando una operación de servidor o script administrativo que emplee la clave service_role únicamente en el servidor.

Las verificaciones de permisos deben realizarse en el backend y mediante políticas RLS.

---

# 7. DASHBOARD

Crear un panel administrativo con estadísticas reales de Supabase.

### Tarjetas principales

- Total de miembros.
- Miembros activos.
- Membresías vencidas.
- Membresías próximas a vencer.
- Ingresos del mes.
- Ingresos del día.
- Clases programadas para hoy.
- Ingresos registrados al gimnasio durante el día.

### Gráficos

- Evolución de miembros.
- Ingresos mensuales.
- Distribución de membresías.
- Miembros activos y vencidos.
- Estadísticas de asistencia al gimnasio.

### Actividad reciente

Mostrar:
- Últimos miembros registrados.
- Últimos pagos.
- Próximos vencimientos.
- Últimos ingresos al gimnasio.
- Clases próximas.

Todos los datos deben proceder de consultas reales a Supabase.

---

# 8. MÓDULO DE MIEMBROS

Crear un sistema CRUD completo.

### Tabla de miembros

Columnas:

- Nombre completo.
- CI.
- Teléfono.
- Correo electrónico.
- Membresía actual.
- Fecha de inicio.
- Fecha de vencimiento.
- Estado.
- Acciones.

### Funcionalidades

- Registrar miembro.
- Editar miembro.
- Consultar perfil.
- Desactivar miembro.
- Buscar por nombre.
- Buscar por CI.
- Buscar por teléfono.
- Filtrar por estado.
- Filtrar por membresía.
- Paginación.

El CI debe ser obligatorio y único.

Almacenar el CI como texto para preservar los ceros iniciales.

### Perfil del miembro

Mostrar:

- Fotografía.
- Nombre completo.
- CI.
- Teléfono.
- Correo.
- Estado del miembro.
- Membresía actual.
- Fecha de inicio.
- Fecha de vencimiento.
- Historial de membresías.
- Historial de pagos.
- Historial de accesos.
- Reservas de clases.

---

# 9. MÓDULO DE MEMBRESÍAS

Crear una interfaz de tarjetas para administrar los planes.

Cada plan debe mostrar:

- Nombre.
- Precio en bolivianos (Bs).
- Duración en días.
- Beneficios.
- Cantidad de miembros asociados.
- Estado.

### Funcionalidades

- Crear membresía.
- Editar membresía.
- Activar o desactivar.
- Eliminar si no existen relaciones que lo impidan.
- Consultar miembros asociados.

Las membresías desactivadas no deben estar disponibles para nuevas asignaciones o renovaciones.

No permitir que una membresía desactivada autorice el ingreso de un miembro.

---

# 10. MÓDULO DE CLASES

Crear un calendario visual mediante FullCalendar.

Vistas:
- Diaria.
- Semanal.
- Mensual.

Cada sesión debe mostrar:
- Nombre de la clase.
- Instructor.
- Fecha.
- Hora de inicio.
- Duración.
- Capacidad total.
- Cupos ocupados.
- Cupos disponibles.

### Funcionalidades

- Crear clases.
- Editar clases.
- Programar sesiones.
- Cancelar sesiones.
- Consultar participantes.
- Controlar capacidad.
- Consultar historial.

No permitir reservas duplicadas.

No permitir reservas cuando se alcance el límite de capacidad.

Validar que el miembro tenga una membresía vigente para reservar.

Las operaciones de reserva y control de cupos deben estar protegidas contra solicitudes simultáneas.

---

# 11. MÓDULO DE RESERVAS

Crear una tabla con:

- Miembro.
- CI.
- Clase.
- Instructor.
- Fecha.
- Hora.
- Estado.

Estados:
- Confirmada.
- Cancelada.
- Asistió.

Permitir:
- Registrar reservas.
- Cancelar reservas.
- Consultar inscritos.
- Cambiar estado.
- Buscar por miembro.
- Filtrar por fecha y clase.

Las reservas deben relacionarse con sesiones concretas de clases.

---

# 12. MÓDULO DE PAGOS MANUALES

IMPORTANTE: NO implementar pagos en línea.

No utilizar Stripe, PayPal ni pasarelas de pago.

No implementar checkout, enlaces de pago ni procesamiento automático de tarjetas.

Los pagos se realizan físicamente o mediante transferencia bancaria fuera del sistema.

### Métodos disponibles

- Efectivo.
- Transferencia bancaria.
- Tarjeta mediante POS físico.

### Tabla de pagos

Columnas:

- Miembro.
- CI.
- Concepto.
- Monto.
- Fecha.
- Método.
- Estado.
- Usuario que registró el pago.
- Acciones.

Estados:
- Pagado.
- Pendiente.

### Funcionalidades

- Registrar pago manual.
- Editar un registro cuando corresponda.
- Confirmar un pago pendiente.
- Consultar historial.
- Filtrar por fecha.
- Filtrar por miembro.
- Filtrar por método.
- Generar comprobante imprimible.
- Consultar ingresos diarios.
- Consultar ingresos mensuales.

Mostrar siempre los montos en bolivianos (Bs).

### Renovación de membresía

Al registrar un pago, permitir asociarlo a una nueva membresía o renovación.

Reglas:

1. Un pago pendiente no activa ni renueva membresías.
2. Un pago confirmado puede activar o renovar la membresía.
3. La renovación debe conservar el historial anterior.
4. Si el miembro todavía tiene una membresía vigente, la nueva debe comenzar después de su fecha de vencimiento, evitando perder días pagados.
5. Si la membresía anterior ya venció, calcular la nueva fecha de inicio desde la fecha local actual.
6. La fecha de vencimiento se calcula utilizando la duración del plan.
7. Impedir que una misma confirmación de pago genere dos renovaciones.

Implementar esta operación mediante una transacción segura en PostgreSQL o una función RPC.

---

# 13. CONTROL DE ACCESO MEDIANTE DICTADO DEL CI

ESTE ES UNO DE LOS MÓDULOS MÁS IMPORTANTES DEL SISTEMA.

El objetivo es que un miembro pueda identificarse dictando su número de Cédula de Identidad y que el sistema determine si puede ingresar al gimnasio.

### Diseño de pantalla

Crear una pantalla especialmente diseñada para recepción.

Mostrar:

- Nombre del gimnasio.
- Fecha y hora.
- Un botón grande con icono de micrófono.
- Texto: "Dicta tu número de CI para verificar tu ingreso".
- Campo de CI reconocido.
- Botón "Verificar acceso".
- Alternativa para ingresar el CI manualmente.

El diseño debe ser muy claro, con controles grandes y fáciles de utilizar.

### Reconocimiento de voz

Utilizar Web Speech API del navegador.

Configurar preferentemente el idioma español de Bolivia:

es-BO

Si no está disponible, permitir una alternativa como es-ES.

Funcionamiento:

1. El usuario pulsa el micrófono.
2. El navegador solicita permiso para utilizarlo.
3. La persona dicta su número de CI.
4. El navegador convierte la voz en texto.
5. El sistema interpreta los números reconocidos.
6. Convertir palabras numéricas en español a dígitos cuando la interpretación sea inequívoca.
7. Mostrar el CI reconocido en un campo editable.
8. El usuario revisa y corrige el resultado si es necesario.
9. Al pulsar "Verificar acceso", enviar el CI al backend.

Implementar un fallback para navegadores que no soporten Web Speech API.

En ese caso, mostrar directamente el teclado de ingreso manual.

IMPORTANTE:
- No guardar grabaciones de audio.
- No implementar identificación biométrica de voz.
- La voz únicamente sirve para convertir el dictado en números.
- No permitir el ingreso automáticamente después de reconocer la voz.
- El backend siempre debe verificar el CI y la membresía.

### REGLAS DE AUTORIZACIÓN

El backend debe buscar el miembro mediante el CI y consultar la membresía vigente.

El ingreso solamente será autorizado cuando:

1. El miembro exista.
2. El miembro tenga estado activo.
3. Exista una suscripción vigente.
4. La fecha actual sea igual o posterior a la fecha de inicio.
5. La fecha actual sea igual o anterior a la fecha de vencimiento.
6. La membresía asociada esté activa.
7. La suscripción tenga estado active.

### ACCESO PERMITIDO

Mostrar:

- Indicador visual verde.
- Mensaje grande: "ACCESO PERMITIDO".
- Nombre completo.
- Fotografía, si existe.
- CI parcialmente oculto.
- Nombre de la membresía.
- Fecha de vencimiento.
- Hora de ingreso.

### ACCESO DENEGADO

Mostrar:

- Indicador visual rojo.
- Mensaje grande: "ACCESO DENEGADO".
- Nombre del miembro cuando exista.
- Motivo de la denegación.

Motivos posibles:

- CI no registrado.
- Membresía vencida.
- Membresía todavía no vigente.
- Membresía pendiente.
- Miembro inactivo.
- Membresía desactivada.
- No existe una suscripción vigente.

### REGISTRO DE ACCESO

Cada intento debe registrarse en access_logs.

Guardar:
- ID del miembro, si existe.
- Resultado: allowed/denied.
- Motivo.
- Fecha y hora.
- Método: voice/manual.
- Usuario responsable.

No almacenar el CI completo en access_logs.

Si el CI no pertenece a ningún miembro, registrar el intento sin guardar el número completo.

### SEGURIDAD

La validación debe realizarse en el backend.

Crear una función PostgreSQL RPC o una operación equivalente protegida que:

1. Compruebe que el usuario autenticado tenga rol admin o receptionist.
2. Reciba el CI.
3. Consulte al miembro.
4. Consulte la membresía vigente.
5. Verifique las fechas utilizando la zona horaria del gimnasio.
6. Determine si el ingreso está permitido.
7. Registre el resultado.
8. Devuelva una respuesta segura al frontend.

El cliente nunca debe poder modificar el resultado de una autorización.

No confiar en valores de estado enviados desde el navegador.

No debe existir ninguna operación frontend que permita forzar un resultado permitido.

### FUTURA INTEGRACIÓN CON HARDWARE

Diseñar el módulo de forma que posteriormente se pueda conectar con:

- Torniquetes.
- Cerraduras eléctricas.
- Controladores de acceso.
- Dispositivos externos mediante API.

No simular que una puerta física se ha abierto si no existe hardware conectado.

---

# 14. HISTORIAL DE ACCESOS

Crear una sección independiente para consultar los registros.

Columnas:

- Miembro.
- CI parcialmente oculto, cuando corresponda.
- Fecha.
- Hora.
- Resultado.
- Motivo.
- Método de identificación.
- Usuario responsable.

Filtros:

- Por fecha.
- Por miembro.
- Por resultado.
- Por método.

Agregar estadísticas:
- Ingresos permitidos del día.
- Ingresos denegados.
- Total de intentos.
- Miembros con más asistencias.

---

# 15. CONFIGURACIÓN

Crear un formulario para configurar el gimnasio.

Campos:

- Nombre.
- Dirección.
- Teléfono.
- Correo electrónico.
- Zona horaria.
- Hora de apertura.
- Hora de cierre.

Configurar inicialmente:

America/La_Paz

Permitir modificar la información desde el panel de administrador.

---

# 16. REPORTES

Crear un módulo con reportes y filtros por fechas.

Reportes:

1. Miembros registrados.
2. Miembros activos.
3. Membresías vencidas.
4. Renovaciones.
5. Ingresos económicos.
6. Pagos por método.
7. Clases realizadas.
8. Reservas.
9. Asistencia a clases.
10. Ingresos al gimnasio.
11. Intentos de acceso denegados.

Permitir visualizar los datos en tablas y gráficos.

Agregar exportación a CSV cuando corresponda.

Los ingresos económicos deben calcularse únicamente con pagos confirmados.

---

# 17. BASE DE DATOS SUPABASE

Crear las migraciones SQL necesarias para las siguientes tablas.

Utilizar UUID como clave primaria, timestamps, claves foráneas e índices.

### gym_users

- id (uuid, PK, referencia a auth.users).
- full_name (text).
- role (text: admin/receptionist).
- created_at (timestamptz).

### gym_config

- id (uuid, PK).
- gym_name (text).
- address (text).
- phone (text).
- email (text).
- timezone (text).
- opening_time (time).
- closing_time (time).
- created_at (timestamptz).

### members

- id (uuid, PK).
- name (text, NOT NULL).
- ci (text, UNIQUE, NOT NULL).
- phone (text).
- email (text).
- profile_image (text).
- status (text: active/inactive).
- created_at (timestamptz).

### memberships

- id (uuid, PK).
- name (text).
- price (numeric).
- duration_days (integer).
- benefits (text[]).
- is_active (boolean).
- created_at (timestamptz).

### member_memberships

Esta tabla mantiene el historial de membresías de cada persona.

- id (uuid, PK).
- member_id (uuid, FK).
- membership_id (uuid, FK).
- start_date (date).
- end_date (date).
- price_at_purchase (numeric).
- status (text: active/pending/expired/cancelled).
- registered_by (uuid).
- created_at (timestamptz).

### payments

- id (uuid, PK).
- member_id (uuid, FK).
- member_membership_id (uuid, FK, nullable).
- amount (numeric).
- concept (text).
- payment_date (date).
- method (text: cash/transfer/pos).
- status (text: paid/pending).
- notes (text).
- registered_by (uuid).
- created_at (timestamptz).

### classes

- id (uuid, PK).
- name (text).
- instructor (text).
- duration_minutes (integer).
- is_active (boolean).
- created_at (timestamptz).

### class_sessions

- id (uuid, PK).
- class_id (uuid, FK).
- session_date (date).
- start_time (time).
- capacity (integer).
- status (text: scheduled/cancelled/completed).
- created_at (timestamptz).

### bookings

- id (uuid, PK).
- member_id (uuid, FK).
- class_session_id (uuid, FK).
- status (text: confirmed/cancelled/attended).
- created_at (timestamptz).

### access_logs

- id (uuid, PK).
- member_id (uuid, FK, nullable).
- decision (text: allowed/denied).
- reason (text).
- method (text: voice/manual).
- user_id (uuid, nullable).
- checked_at (timestamptz).

No almacenar el CI completo en esta tabla.

### Consideraciones adicionales

- Crear índices para búsquedas frecuentes.
- Crear restricciones CHECK para estados.
- Evitar montos negativos.
- Evitar CI duplicados.
- Evitar reservas duplicadas.
- Establecer claves foráneas correctamente.
- Utilizar numeric para dinero, no Float.
- Definir políticas RLS.
- Crear las funciones RPC necesarias.
- Utilizar transacciones para operaciones críticas.

Implementar todas las migraciones dentro de supabase/migrations.

---

# 18. SEGURIDAD Y ROW LEVEL SECURITY

Implementar RLS en las tablas que contienen información del gimnasio.

Las políticas deben considerar el rol del usuario autenticado.

El administrador tendrá acceso completo.

El recepcionista tendrá acceso únicamente a las operaciones permitidas.

Las validaciones de roles deben ejecutarse de manera segura, sin confiar en información enviada por el frontend.

Crear funciones auxiliares para consultar roles cuando sea conveniente.

IMPORTANTE:

- No utilizar SUPABASE_SERVICE_ROLE_KEY en componentes cliente.
- No colocar secretos en NEXT_PUBLIC_.
- Utilizar variables de entorno.
- Validar sesiones en el servidor.
- Proteger las rutas privadas.
- Proteger todas las mutaciones.
- Evitar IDOR y modificación de registros ajenos.
- No exponer información personal innecesaria.
- No confiar únicamente en las políticas visuales de los botones.

---

# 19. VARIABLES DE ENTORNO

Crear un archivo .env.example.

Incluir:

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

La clave service_role debe utilizarse exclusivamente desde código del servidor cuando sea estrictamente necesario.

Documentar la configuración de Supabase en README.md.

No subir .env.local a Git.

---

# 20. ESTRUCTURA RECOMENDADA

Organizar el código de manera modular.

Ejemplo:

src/
  app/
    (public)/
      page.tsx
      login/
      forgot-password/
    (dashboard)/
      dashboard/
        page.tsx
        members/
        memberships/
        classes/
        bookings/
        payments/
        access-control/
        access-history/
        reports/
        users/
        settings/
    actions/
    api/

  components/
    ui/
    layout/
    dashboard/
    members/
    memberships/
    classes/
    bookings/
    payments/
    access-control/
    reports/

  lib/
    supabase/
      client.ts
      server.ts
      middleware.ts
    validations/
    utils/

  services/
  hooks/
  types/

supabase/
  migrations/
  seed.sql

public/

README.md
IMPLEMENTATION_PLAN.md
AGENTS.md
.env.example

Puedes modificar esta estructura cuando exista una justificación técnica, manteniendo una separación clara de responsabilidades.

---

# 21. ETAPAS DE IMPLEMENTACIÓN

Desarrollar el proyecto en las siguientes etapas.

## ETAPA 1: Configuración inicial

- Analizar el proyecto.
- Preparar Next.js.
- Instalar dependencias.
- Configurar Tailwind.
- Configurar shadcn/ui.
- Crear estructura de carpetas.
- Preparar diseño general.
- Crear Landing Page.

## ETAPA 2: Supabase y autenticación

- Configurar Supabase.
- Crear migraciones SQL.
- Crear tablas.
- Configurar RLS.
- Implementar login.
- Implementar recuperación de contraseña.
- Implementar roles.
- Proteger rutas.

## ETAPA 3: Dashboard y administración

- Crear Sidebar.
- Crear Header.
- Crear Dashboard.
- Implementar estadísticas.
- Crear módulo de miembros.
- Crear módulo de membresías.
- Implementar operaciones CRUD.

## ETAPA 4: Clases y reservas

- Crear gestión de clases.
- Crear calendario.
- Crear sesiones.
- Crear reservas.
- Validar cupos.
- Implementar historial.

## ETAPA 5: Pagos manuales

- Crear módulo de pagos.
- Registrar pagos en efectivo.
- Registrar transferencias.
- Registrar pagos mediante POS.
- Implementar confirmación.
- Implementar renovaciones.
- Generar comprobantes.

No implementar pasarelas de pago.

## ETAPA 6: Control de acceso

- Crear pantalla de recepción.
- Implementar Web Speech API.
- Implementar conversión de dictado a números.
- Implementar ingreso manual.
- Crear validación segura del CI.
- Implementar autorización.
- Implementar denegación.
- Registrar intentos.
- Crear historial de accesos.

## ETAPA 7: Reportes y configuración

- Crear configuración.
- Crear reportes.
- Implementar gráficos.
- Implementar filtros.
- Implementar exportación CSV.

## ETAPA 8: Pruebas y optimización

- Revisar todos los módulos.
- Verificar CRUD.
- Comprobar autenticación.
- Verificar permisos.
- Comprobar RLS.
- Probar control de acceso.
- Probar renovaciones.
- Verificar relaciones.
- Corregir errores.
- Optimizar rendimiento.
- Revisar responsive.

---

# 22. CRITERIOS DE CALIDAD Y FINALIZACIÓN

El proyecto solamente se considerará funcional cuando:

- El usuario pueda iniciar y cerrar sesión.
- Los roles funcionen correctamente.
- Las rutas estén protegidas.
- Los datos se almacenen realmente en Supabase.
- Los miembros puedan registrarse y editarse.
- Las membresías puedan crearse y administrarse.
- Los pagos manuales puedan registrarse.
- Las renovaciones actualicen correctamente las fechas.
- Los pagos pendientes no habiliten accesos.
- Las clases y reservas funcionen correctamente.
- El CI pueda introducirse mediante teclado o dictado.
- El backend pueda validar la membresía.
- Los accesos permitidos y denegados queden registrados.
- El historial de accesos funcione.
- Los reportes utilicen datos reales.
- No existan errores importantes de TypeScript o lint.
- No existan secretos expuestos.

Crear documentación para instalar, configurar y ejecutar el proyecto.

Al finalizar cada etapa, presentar:
1. Funcionalidades implementadas.
2. Archivos creados o modificados.
3. Migraciones ejecutadas o pendientes.
4. Pruebas realizadas.
5. Errores encontrados y corregidos.
6. Tareas pendientes de la siguiente etapa.

No afirmar que una función está terminada si todavía utiliza datos simulados o carece de conexión real.

---

# 23. FLUJO DE TRABAJO CON SPECS (SKILLS `/spec` Y `/spec-impl`)

El repositorio tiene instaladas dos skills que implementan el método de desarrollo guiado por especificaciones. Su metadato está registrado en `skills-lock.json` y su contenido vive en `.agents/skills/`:

| Skill       | Ubicación                      | Función                                                                                                                                              |
| ----------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spec`      | `.agents/skills/spec/`         | Diseña la especificación de una funcionalidad con el usuario, mediante preguntas. No escribe código.                                                |
| `spec-impl` | `.agents/skills/spec-impl/`    | Implementa una spec **aprobada**, crea la rama `spec-NN-slug` y avanza paso a paso con pausas para revisar el diff.                                 |

La plantilla de referencia de una spec está en `.agents/skills/spec/template.md`.

## 23.1 Cuándo usar cada skill

- Usa `/spec <descripción breve>` **antes de escribir código** para cualquier módulo, funcionalidad o cambio de alcance que no sea un arreglo trivial.
- Usa `/spec-impl <NN-slug>` únicamente cuando la spec esté revisada y aprobada por una persona.
- Los arreglos pequeños y evidentes (typos, estilos, un bug acotado) no requieren spec.
- La spec reemplaza a la improvisación dentro de una etapa de la sección 21. `IMPLEMENTATION_PLAN.md` sigue siendo el plan general del proyecto; las specs son las unidades de trabajo concretas dentro de ese plan.

## 23.2 Ciclo de vida de una spec

1. `/spec` hace preguntas de contexto, alcance, datos, integración, persistencia, UX, riesgos y decisiones cerradas. **Las preguntas de la fase de aclaración no se omiten**: si el usuario insiste en saltarlas, se registra esa decisión en la spec.
2. La spec se guarda en `specs/NN-slug-en-kebab-case.md`, con numeración secuencial a dos dígitos (`01-`, `02-`, …). Si `specs/` no existe, se crea al guardar la primera spec.
3. La spec nace en estado `Borrador` (`Draft`). **Solo una persona la pasa a `Aprobado`** después de releerla. Un agente nunca aprueba su propia spec.
4. `/spec-impl` valida el estado y **se detiene si no significa "Aprobado"**. No se crea rama ni se toca código en ese caso.
5. Con la spec aprobada, `/spec-impl` crea y cambia a la rama `spec-NN-slug` (por ejemplo `spec-03-control-acceso`).
6. Se implementa paso por paso siguiendo el plan de la spec, con pausas para revisar el diff y sin salirse del alcance.
7. Al terminar todos los pasos se verifican los criterios de aceptación uno por uno; si pasan, la persona marca la spec como `Implementado` (`Implemented`) antes de fusionar la rama.

Estados válidos: `Borrador`, `En revisión`, `Aprobado`, `Implementado`, `Obsoleto` (equivalentes en inglés aceptados por las skills). Mantén el mismo vocabulario en todas las specs del repositorio.

## 23.3 Estructura obligatoria de una spec

1. Encabezado con estado, dependencias (si las hay), fecha real y objetivo en **una sola frase**.
2. `## Alcance` con dos bloques explícitos: **dentro** y **fuera** del alcance (lo diferido se anota para una spec futura).
3. `## Modelo de datos` con nombres reales; si no hay datos nuevos, decirlo explícitamente.
4. `## Plan de implementación` numerado; cada paso deja el sistema funcionando y es commiteable por sí solo.
5. `## Criterios de aceptación` como checklist booleano y verificable (nada de "que funcione bien").
6. `## Decisiones` tomadas y descartadas, cada una con su motivo.
7. `## Riesgos` solo si aportan (con mitigación).
8. Cierre con lo que **no** está en la spec.

## 23.4 Reglas para los agentes

- **Nunca escribir código durante `/spec`.** El único archivo que se escribe es la spec en `specs/`.
- **Nunca implementar una spec que no esté `Aprobado`.** Tampoco "empezar igual" si el usuario lo pide: se le indica que cambie el estado.
- **Nunca aprobar ni marcar como `Implementado` una spec por cuenta propia.** Ese cambio lo hace la persona.
- **No ampliar el alcance durante la implementación.** Lo que aparezca fuera de alcance se anota para otra spec, no se implementa "de paso".
- **Ante una ambigüedad, detenerse y preguntar** con dos o tres opciones concretas; no improvisar.
- **Respetar el plan de la spec al pie de la letra.** Las mejoras se proponen como observación y se acuerdan en la spec antes de codificarlas.
- **No hacer push.** Las ramas de spec se fusionan cuando la persona lo decida.

## 23.5 Configuración del flujo

La configuración vive en `specs/.spec-config.yml` y se crea con la primera spec. Si el archivo no existe, aplican los valores por defecto:

```yaml
# true  → /spec-impl crea y cambia a la rama spec-NN-slug sin preguntar
# false → /spec-impl pide confirmación [y/N] antes de crear la rama
AutoCreateBranch: true

# false → /spec-impl nunca commitea; el commit lo decide la persona
# true  → /spec-impl commitea cada paso como spec-NN-step-MM
AutoCommitSteps: false
```

No sobrescribas este archivo si ya existe: son ajustes de la persona.

## 23.6 Relación con las etapas de la sección 21

Las etapas de la sección 21 definen el orden general del proyecto. Dentro de cada etapa, el trabajo se organiza en specs: una spec por funcionalidad o por bloque coherente. Antes de abrir una spec nueva, revisa `specs/` para no duplicar ni contradecir lo ya especificado, y declara en el encabezado las specs de las que depende.

Si una spec contradice las reglas de este documento (seguridad, RLS, validación en backend, prohibición de datos simulados), las reglas de este documento prevalecen y la spec debe corregirse antes de aprobarse.

---

# OBJETIVO FINAL

Construir Fit IA como un sistema profesional de gestión de gimnasios utilizando Next.js y Supabase.

La funcionalidad diferenciadora será el control de acceso mediante dictado del número de Cédula de Identidad, verificando en tiempo real si el miembro tiene una membresía vigente.

El sistema debe ser escalable, seguro, mantenible y estar preparado para futuras integraciones con dispositivos físicos de control de acceso.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
