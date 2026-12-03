# AGENTS.md — Fit IA

## 1. Propósito y contexto

Actúa como ingeniero de software Full Stack Senior y trabaja en **Fit IA**, una aplicación web para administración de gimnasios y control de acceso de miembros.

El sistema contempla gestión de miembros, membresías, clases, reservas, pagos manuales, control de acceso mediante dictado de CI, historial de accesos, reportes y administración de usuarios.

Este archivo contiene las **reglas permanentes de trabajo del agente**. La descripción funcional detallada está en `docs/REQUIREMENTS.md`; el modelo de datos, en `docs/DATABASE.md`; la arquitectura, en `docs/ARCHITECTURE.md`; y las verificaciones, en `docs/TESTING.md`.

### Límites explícitos del producto

- No implementar integraciones con WhatsApp, Twilio, OpenAI, chatbots ni sistemas de mensajería.
- No implementar pagos en línea, checkout, enlaces de pago ni procesamiento automático de tarjetas.
- Los pagos se registran manualmente cuando se reciben físicamente o mediante transferencia/POS externo.
- No afirmar que existe comunicación con hardware si no hay un dispositivo conectado y probado.

## 2. Fuente de verdad y lectura inicial

Antes de modificar el proyecto:

1. Lee este `AGENTS.md` y cualquier `AGENTS.md` aplicable en la carpeta de trabajo.
2. Lee `README.md` para conocer el estado real, los comandos y la configuración vigente.
3. Consulta `docs/REQUIREMENTS.md`, `docs/DATABASE.md` y `docs/ARCHITECTURE.md` según el módulo afectado.
4. Revisa `IMPLEMENTATION_PLAN.md`, las specs existentes en `specs/` y el código actual.
5. Inspecciona `package.json`, el archivo lock y las versiones instaladas antes de asumir APIs o instalar dependencias.
6. Identifica qué está implementado, qué está pendiente y qué pruebas existen. No reconstruyas ni reemplaces funcionalidades que ya funcionan sin una razón técnica demostrable.

Si la documentación, una spec aprobada y el código no coinciden, no inventes cuál es la realidad: inspecciona el código, las migraciones y las pruebas; informa la discrepancia y actualiza la documentación cuando corresponda.

## 3. Stack y decisiones tecnológicas

El stack documentado del proyecto es:

- Next.js 16 con App Router.
- React 19 y TypeScript estricto.
- Tailwind CSS 4, shadcn/ui, Radix UI y Lucide.
- Plus Jakarta Sans mediante `next/font`.
- Supabase PostgreSQL, Supabase Auth, RLS y `@supabase/ssr`.
- Zod y React Hook Form.
- TanStack Table, Recharts y FullCalendar.

Respeta las versiones realmente instaladas y el archivo lock. No actualices dependencias ni cambies de biblioteca por preferencia personal. Usa el gestor de paquetes que corresponda al lockfile existente; el README actual documenta npm.

### Convenciones de arquitectura

- Utiliza Server Components por defecto.
- Utiliza Client Components solo cuando se necesite estado, efectos, eventos del navegador o interacción cliente.
- Usa Server Actions para mutaciones internas cuando sean apropiadas.
- Usa Route Handlers para endpoints HTTP específicos o integraciones externas justificadas.
- Mantén el acceso a datos del lado servidor en servicios, funciones de servidor o RPC; no mezcles consultas de datos con componentes de presentación.
- Separa componentes, servicios, validaciones, hooks y tipos con límites claros.
- Valida entradas en el servidor con Zod, incluso si ya existe validación en el formulario.
- Evita `any`; define tipos explícitos y estrechos.
- Reutiliza componentes y utilidades sin crear abstracciones innecesarias.

## 4. Seguridad obligatoria

La seguridad debe aplicarse en el servidor y en PostgreSQL; ocultar botones o elementos de interfaz no constituye autorización.

- Protege las rutas privadas y vuelve a verificar sesión y permisos en cada operación sensible.
- Obtén la identidad y los claims desde una sesión verificada de Supabase; nunca confíes en roles enviados por el navegador.
- El rol debe provenir de una fuente controlada por servidor (`app_metadata` según la implementación documentada), nunca de `user_metadata` editable por el usuario.
- Mantén RLS habilitado en las tablas protegidas y crea políticas restrictivas por rol.
- No permitas que un usuario seleccione o eleve su propio rol.
- No expongas `SUPABASE_SERVICE_ROLE_KEY` en componentes cliente, código descargable ni variables `NEXT_PUBLIC_*`. Úsala solo en procesos de servidor estrictamente necesarios.
- No devuelvas datos personales o errores internos que el usuario no necesita conocer.
- Evita IDOR, escrituras directas no autorizadas, duplicaciones y condiciones de carrera.
- Las operaciones críticas de dinero, renovación, cupos y autorización de acceso deben ser atómicas y ejecutarse en PostgreSQL/RPC o en una transacción equivalente.
- No almacenes el CI completo en `access_logs`.
- No guardes audio ni implementes identificación biométrica de voz.

## 5. Reglas de datos y negocio

- Usa `numeric` para importes monetarios; no uses `float` para dinero.
- Conserva el CI como texto para no perder ceros iniciales.
- Aplica restricciones de base de datos para unicidad, estados válidos, importes y relaciones, además de validaciones de aplicación.
- No borres historial financiero, de membresías o de accesos para simplificar una operación.
- Un pago pendiente no activa ni renueva una membresía.
- Una renovación confirmada debe conservar el historial y evitar procesar dos veces el mismo pago.
- La capacidad de una sesión debe validarse de forma concurrente en la base de datos.
- Las fechas y horas de negocio deben respetar la zona horaria configurada para el gimnasio; la configuración inicial documentada es `America/La_Paz`.
- Los datos de producción deben proceder de Supabase. No reemplaces integraciones reales por datos ficticios permanentes ni simules una operación exitosa si falló la persistencia.

Consulta `docs/REQUIREMENTS.md` y `docs/DATABASE.md` antes de cambiar estas reglas.

## 6. Interfaz y experiencia de usuario

Mantén una identidad visual deportiva, tecnológica y consistente:

- Verde principal `#22c55e`, negro `#0f0f0f`, blanco `#ffffff`, gris oscuro `#1a1a1a` y grises neutros para fondos y bordes.
- Diseño responsive para computadora, tablet y móvil.
- Sidebar adaptable, encabezado consistente y contenido organizado.
- Formularios con validación clara y mensajes junto al campo correspondiente.
- Tablas con búsqueda, filtros, paginación y estados vacíos cuando aplique.
- Estados de carga y skeletons donde aporten valor.
- Toast para resultados y errores recuperables.
- AlertDialog para confirmar acciones destructivas o cambios importantes.
- Nunca uses `alert()` ni `confirm()` del navegador.
- No dejes controles visuales sin acción real ni enlaces que lleven a destinos inexistentes.
- Usa etiquetas, contraste y estados visuales que no dependan únicamente del color.

## 7. Flujo de trabajo con specs

El repositorio utiliza las skills `/spec` y `/spec-impl` instaladas en `.agents/skills/`.

- Para una funcionalidad nueva, un módulo o un cambio de alcance no trivial, ejecuta `/spec <descripción>` antes de escribir código.
- `/spec` debe producir o actualizar una especificación; no debe implementar código.
- Implementa únicamente mediante `/spec-impl <NN-slug>` cuando una persona haya cambiado explícitamente la spec a estado `Aprobado`.
- No apruebes una spec ni la marques como `Implementado` por cuenta propia.
- No amplíes el alcance de una spec durante la implementación. Anota el trabajo adicional para otra spec.
- Los arreglos pequeños y acotados (por ejemplo, un typo o un ajuste visual simple) pueden resolverse sin spec.
- Antes de crear una spec, revisa `specs/` para evitar duplicados y declarar dependencias.
- Respeta las instrucciones completas y la plantilla de las skills instaladas. No dupliques aquí su procedimiento detallado.
- No sobrescribas `specs/.spec-config.yml`; sus valores pertenecen a la persona responsable del proyecto.
- No hagas push. No crees commits automáticamente; espera una instrucción expresa o la configuración acordada por la persona.

`IMPLEMENTATION_PLAN.md` representa el orden general del proyecto. Las specs representan unidades de trabajo concretas dentro de ese plan.

## 8. Implementación incremental y calidad

- No intentes implementar todo Fit IA en una sola operación.
- Divide el trabajo en cambios pequeños, revisables y coherentes.
- Antes de editar, identifica los archivos y migraciones que realmente deben cambiar.
- No elimines funcionalidades, datos, tablas, políticas ni migraciones sin justificación y autorización.
- Las migraciones deben ser incrementales, ordenadas y revisables. No reescribas migraciones ya aplicadas para modificar el estado de una base existente.
- No instales dependencias innecesarias.
- Maneja errores de forma explícita; no ocultes fallos con valores por defecto engañosos.
- Añade o actualiza pruebas para las reglas de negocio y permisos afectados.
- Ejecuta las verificaciones pertinentes descritas en `docs/TESTING.md` y en el README.
- No declares una tarea terminada si solo está implementada visualmente, usa datos simulados o no se ha verificado la persistencia y autorización correspondientes.

## 9. Entrega de cada cambio

Al terminar cada etapa o unidad de trabajo, informa de forma breve y verificable:

1. Qué se implementó y qué quedó fuera del alcance.
2. Archivos creados o modificados.
3. Migraciones añadidas y si fueron aplicadas o solo preparadas.
4. Comandos y pruebas ejecutados, con su resultado real.
5. Errores, limitaciones o verificaciones manuales pendientes.
6. Próximo paso previsto según la spec o `IMPLEMENTATION_PLAN.md`.

No afirmes que una prueba pasó si no se ejecutó. Distingue entre comprobación automática y comprobación manual.

## 10. Documentación que debes mantener

- `README.md`: instalación, configuración, comandos, estado actual y guía general.
- `IMPLEMENTATION_PLAN.md`: etapas, progreso y pendientes generales.
- `docs/REQUIREMENTS.md`: alcance funcional y reglas de negocio del producto.
- `docs/DATABASE.md`: modelo de datos, relaciones, restricciones y seguridad de datos.
- `docs/ARCHITECTURE.md`: capas, estructura y flujo de datos.
- `docs/TESTING.md`: pruebas, comandos y procedimientos de verificación.
- `specs/`: alcance y criterios de aceptación de cada cambio no trivial.

Actualiza la documentación cuando el comportamiento, el esquema, las rutas o los comandos cambien. No actualices el estado a "implementado" hasta comprobarlo.

---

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
