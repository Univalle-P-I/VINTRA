# Matriz de integración Frontend–Backend basada en historias y esquema

## Propósito

Este documento organiza la integración de VINTRA por historias de usuario
(HU1–HU12) y contrasta sus necesidades con las migraciones SQL de
[`database/migrations/`](../../database/migrations/) y el código Backend
disponible. No aprueba contratos nuevos ni convierte rutas de PRs abiertas en
endpoints vigentes.

La matriz sirve para que Backend, Frontend, Base de Datos y producto identifiquen
qué se puede integrar hoy, qué requiere implementación y qué contradicciones
deben resolverse. Las historias HU1–HU12 compartidas por el equipo son la fuente
funcional de esta revisión; antes de publicar, conviene enlazar aquí su ubicación
canónica en el repositorio.

## Fuentes y autoridad

Para tomar decisiones se aplica este orden:

1. **Historias HU1–HU12:** definen el comportamiento funcional esperado.
2. **DDL integrado en `develop`:** las migraciones SQL determinan tablas,
   columnas, tipos, relaciones, valores enumerados y restricciones persistidas.
   Se usa como línea base el esquema asociado a la PR [#115](https://github.com/Univalle-P-I/VINTRA/pull/115).
3. **Código Backend integrado:** determina qué operaciones y validaciones están
   efectivamente disponibles en la API.
4. **Frontend:** evidencia pantallas, interacciones y necesidades de consumo.
   Se revisan `LoginPage`, `PeoplePanel`, `FleetPanel`, `RoutePanel`,
   `OperationsPanel`, `RolePanels`, `OverviewPanel`, `MapView` y el estado local
   de `store.tsx`. El Frontend ayuda a definir proyecciones y detectar brechas;
   no reemplaza las historias ni define el modelo de datos.

Cuando una historia y el DDL no coinciden, no se debe adaptar silenciosamente el
contrato a la pantalla. Se registra la brecha y producto/Base de Datos decide si
se aclara la historia o se aprueba una migración complementaria. La presencia de
una migración en el repositorio tampoco demuestra que se haya ejecutado en cada
entorno; `synchronize` está desactivado y el despliegue debe verificarse por
separado.

## Estados usados

- **Implementado en Backend:** existe una operación ejecutable en el código
  integrado.
- **Esquema disponible:** hay tablas o restricciones SQL, pero no una operación
  HTTP equivalente.
- **Documentado/propuesto:** aparece en documentación o en una PR no integrada;
  no se debe consumir como contrato vigente.
- **Pendiente de definición:** la historia requiere una regla o dato que el DDL
  y el código actuales no resuelven.
- **Pendiente de implementación:** el esquema y el comportamiento están
  suficientemente definidos, pero falta desarrollar el recurso Backend.
- **Propuesto:** endpoint o payload candidato derivado de HU, DDL y necesidades
  de pantalla; se identifica así en OpenAPI y no está disponible en runtime.
- **Propuesto, bloqueado por esquema:** la historia necesita una relación o
  dato que no existe en el DDL; requiere decisión y migración antes de cerrar
  request/response.

## Matriz por historia de usuario

| HU / módulo | Necesidad funcional y respaldo en el DDL | Backend actual y datos HTTP comprobados | Frontend: necesidad de consumo  | Brecha o acuerdo necesario | Entrega de Backend | Confirmación/entrega de Frontend |
| --- | --- | --- | --- | --- | --- | --- |
| **HU1 — Autenticación y perfiles** | `user_account` almacena `document_type`, `document_id`, `pwd_hash`, estado y datos de cuenta; `profile` asigna roles `ADMIN`, `OP` y `DRIVER`; existen tablas de sesiones y recuperación de contraseña. Ver migraciones [001](../../database/migrations/001_create_user_account.sql), [002](../../database/migrations/002_create_profile.sql), [003](../../database/migrations/003_create_session.sql) y [004](../../database/migrations/004_create_password_reset_token.sql). | **Esquema disponible; flujo HTTP pendiente.** `AuthController` solo declara `@Controller('auth')`, sin handlers; `AuthService` contiene métodos vacíos. No hay payload de login/logout/restablecimiento aprobado por el código actual. El guard JWT global protege rutas salvo las marcadas públicas; `/health` y `/health/db` son públicas. | Pantalla de ingreso y, si están dentro del alcance aprobado, recuperación de credenciales y manejo de sesión/roles. La pantalla no determina por sí sola el identificador de login ni el contenido del token. | Acordar flujo de autenticación, identificador de acceso, duración/renovación/revocación de sesión, respuesta y transporte del JWT, y permisos por rol. La base define `OP`, no `OPERATOR`; no define un rol `CITIZEN`. No asumir que etiquetas visuales equivalen a valores persistidos. | Definir e implementar endpoints, DTOs y respuestas a partir de HU y esquema; documentar el ciclo JWT y los permisos. Aclarar con producto/Base de Datos cualquier rol requerido que no esté en el enum actual. | Confirmar pantallas y estados de sesión requeridos; adaptar el cliente al contrato acordado y enviar/renovar el JWT según se defina. |
| **HU2 — Registro y consulta de vehículos** | `vehicle` contiene UUID, `vehicle_type_id`, `vehicle_status`, `plate CHAR(6)`, `capacity_kg NUMERIC`, `capacity_yd3 NUMERIC` e `is_active`; capacidades tienen `CHECK >= 0` y placa es única. El tipo de vehículo se relaciona con `vehicle_type`. Ver migraciones [006](../../database/migrations/006_create_vehicle_type.sql) y [007](../../database/migrations/007_create_vehicle.sql). | **Esquema disponible; API pendiente.** No hay módulo/controlador de vehículos con operaciones HTTP en el Backend actual. Por tanto, no existe DTO ni request/response de vehículos que pueda declararse vigente. | La pantalla de flota debe permitir consultar/registrar la información que exigen HU y DDL; confirmar controles para tipo, placa, capacidades y estado una vez se publique el contrato. | Acordar validación de formato de placa y unidades/precisión para capacidades, respetando los tipos y restricciones SQL. Definir qué campos se asignan por defecto y cómo se representa el catálogo `vehicle_type`. | Crear entidades/DTOs/servicio/controlador y pruebas; exponer solo campos persistidos o explícitamente derivados y documentar errores. | Entregar los campos que necesita cada pantalla y confirmar que puede mostrar `plate`, capacidades y estados del enum sin redefinirlos. |
| **HU3 — Disponibilidad y estado del vehículo** | El enum SQL permite `AVAILABLE`, `IN_USE`, `MAINTENANCE` y `OUT_OF_SERVICE`; el vehículo tiene `is_active`. Ver [007](../../database/migrations/007_create_vehicle.sql). | **Esquema disponible; API pendiente.** No hay endpoint para listar, cambiar ni calcular disponibilidad. | La pantalla puede necesitar filtrar vehículos disponibles y registrar mantenimiento/fuera de servicio; acordar el momento en que refleja cambios. | Definir si `AVAILABLE`/`IN_USE` se actualizan por asignación, por operación o manualmente, y qué estados permiten una asignación. El DDL no implementa transiciones de estado ni exclusión frente a asignaciones activas. | Definir reglas de transición y validarlas en operaciones transaccionales; acordar si además se necesitan restricciones SQL para evitar carreras. | Confirmar visualización y acciones necesarias, respetando los valores persistidos acordados; no enviar estados inventados por la UI. |
| **HU4 — Personal y cuadrillas** | `driver` se relaciona con `user_account` y opcionalmente con `crew`; `crew_member` almacena `full_name` y una cuadrilla opcional. Ver [014](../../database/migrations/014_create_crew.sql), [015](../../database/migrations/015_create_crew_member.sql) y [016](../../database/migrations/016_create_driver.sql). | **CRUD parcial implementado.** Conductores: `POST/GET /personal/drivers`, `GET/PATCH/DELETE /personal/drivers/:id`; entrada de creación comprobada: `userAccountId` UUID requerido, `crewId` opcional y `startedAt` ISO 8601 con zona horaria opcional. Integrantes: mismos métodos bajo `/personal/crew-members`; creación recibe `fullName` requerido (máximo 120) y `crewId` opcional. Las listas filtran por `isActive` y, para conductores/integrantes, `crewId`; por defecto muestran activos. Las bajas son lógicas y devuelven el recurso actualizado. Las respuestas son entidades serializadas, no un envelope común. Requieren JWT por el guard global; no hay roles declarados en esos controladores. | La pantalla de personal requiere consultar, crear, editar y desactivar conductores e integrantes. Confirmar campos visibles y si se requiere asociar integrantes a una cuadrilla durante el alta. | No confundir un `crew_member` con una cuenta de usuario: su tabla no tiene FK a `user_account`; el conductor sí. No existe endpoint de composición de cuadrilla distinto de asignar `crewId` en estos recursos. La autenticación global requiere token, pero el flujo HTTP de login aún no está implementado. | Mantener los DTOs alineados con SQL; documentar payloads, serialización, errores y requisitos JWT. Resolver cómo se aprovisiona la cuenta de un conductor antes de enviar `userAccountId`. | Consumir las rutas y campos existentes; confirmar cómo obtendrá `userAccountId` y cómo reflejará una baja lógica (`isActive: false`). |
| **HU5 — Cuadrillas y horarios** | `crew` almacena nombre y estado. `schedule` contiene nombre, `start_time` y `end_time`; `microroute_schedule` vincula horario, microrruta y día de semana (1–7). Ver [014](../../database/migrations/014_create_crew.sql), [011](../../database/migrations/011_create_schedule.sql) y [012](../../database/migrations/012_create_microroute_schedule.sql). | **CRUD de cuadrillas implementado:** `POST/GET /cuadrillas`, `GET/PATCH/DELETE /cuadrillas/:id`; creación recibe `name` (string no vacío, máximo 100). La lista permite `isActive` y por defecto devuelve activas. **Horarios de microrruta:** esquema disponible, sin endpoints Backend actuales. | La pantalla de cuadrillas puede administrar cuadrillas y sus integrantes; la planificación puede requerir mostrar horarios asociados a microrrutas. Confirmar con producto qué pantalla cubre cada acción HU. | `schedule` y `microroute_schedule` son horarios de operación de microrruta; no modelan turnos laborales de conductores o integrantes. No registrar como implementado un módulo de turnos de personal por encontrar esas tablas. | Documentar el CRUD existente y, para horarios de microrruta, definir e implementar operaciones basadas en esas relaciones SQL. Si HU requiere turnos laborales, solicitar decisión de esquema antes de crear endpoints. | Confirmar qué vistas muestran cuadrillas y planificación, y validar el contrato antes de integrar horarios; no usar la estructura de horario de ruta como sustituto de turnos laborales. |
| **HU6 — Turnos y disponibilidad del personal** | El DDL tiene `driver.started_at`, `driver.ended_at`, `driver.is_active` y `crew_member.is_active`; no hay tabla específica que modele disponibilidad por trabajador y franja/turno. Las tablas `schedule` y `microroute_schedule` son de rutas. | **Pendiente de definición e implementación.** No existe endpoint de turnos laborales ni DTO de disponibilidad en el Backend actual. | La interfaz puede necesitar consultar y registrar disponibilidad/turnos del personal conforme a HU; debe esperar el modelo y contrato acordados. | El esquema actual no permite representar sin ambigüedad disponibilidad por fecha/turno ni excepciones. Acordar con producto/Base de Datos qué entidad, granularidad, estados y restricciones hacen falta y preparar migración si corresponde. | Presentar la brecha respecto a HU y esperar decisión de esquema; después crear migración, entidades, DTOs, operaciones y pruebas. No exponer `/turnos` como contrato aprobado antes de ello. | Entregar casos de uso y datos que la pantalla necesita, sin elegir por su cuenta una estructura de tablas ni asumir que el horario de microrruta es turno del empleado. |
| **HU7 — Macrorutas** | `macroroute` almacena código, nombre y `geom GEOMETRY(MULTILINESTRING, 4326)` requerido, además de `is_active`. Ver [008](../../database/migrations/008_create_macroroute.sql). | **Esquema disponible; controlador vacío.** Existe estructura de rutas, pero `MacrorutasController` no declara handlers HTTP. Las rutas `/macrorutas` anunciadas en documentación/PRs abiertas no son operaciones implementadas en `develop`. | El módulo de rutas puede necesitar crear, listar, editar y mostrar macrorutas; confirmar cómo la interfaz representará la geometría geográfica exigida. | Verificar HU frente al tipo espacial del DDL: la migración guarda una geometría lineal, no un polígono de sector. Resolver con producto/Base de Datos si satisface el concepto funcional antes de fijar formato GeoJSON o DTO. | Implementar operaciones solo después de acordar el formato de geometría, validaciones espaciales y reglas de unicidad para `code`. | Confirmar capacidad de capturar/visualizar el tipo espacial que se acuerde y consumir el formato documentado; no reemplazar la geometría con campos de UI no persistidos. |
| **HU8 — Microrrutas** | `microroute` está relacionada con `macroroute` y tiene geometría espacial requerida. Ver [009](../../database/migrations/009_create_microroute.sql). | **Esquema disponible; controlador vacío.** No hay handlers de microrrutas ni DTOs HTTP en el módulo actual. | La interfaz debe poder consultar/gestionar microrrutas y su relación con macroruta; validar si la pantalla captura geometría o solo la presenta. | Acordar payload de geometría, sistema de referencia, validación y reglas de asociación con macroruta según el DDL y HU. No copiar los endpoints propuestos en PR #141 como si estuvieran integrados. | Mapear entidad y columna espacial; acordar DTO/serialización GeoJSON u otro formato antes de implementar endpoints. | Confirmar campos y formato de visualización/edición una vez aprobado por Backend y Base de Datos. |
| **HU9 — Barrios y recorrido de microrruta** | `btura_neighborhood` almacena nombre, comuna y `MULTIPOLYGON` SRID 4326; `microroute_neighborhood` vincula microrruta y barrio, guarda `order_visit` único por microrruta y exige orden > 0. Ver [010](../../database/migrations/010_create_btura_neighborhood.sql) y [013](../../database/migrations/013_create_microroute_neighborhood.sql). | **Esquema disponible; controlador vacío.** Existe estructura `/barrios`, pero no handlers; la asociación con microrrutas tampoco tiene API actual. La documentación/PR #141 sigue siendo propuesta mientras no se integre. | La pantalla puede necesitar consultar barrios y ordenar la visita de barrios por microrruta. | Acordar qué operaciones se exponen para modificar el orden y cómo se serializan polígonos y comunas; asegurar que se respeten unicidad y `order_visit > 0`. | Crear endpoints/DTOs después de definir formato espacial, filtros y operaciones de asociación, aplicando restricciones SQL. | Confirmar si la pantalla necesita edición del orden, consulta geográfica o solo visualización; adaptar su consumo al contrato aprobado. |
| **HU10 — Asignación de recursos** | `assignment` persiste `driver_id`, `microroute_schedule_id`, `vehicle_id`, estado (`SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`), fechas programadas/reales y `is_active`. Tiene FK y validación de rangos, y unicidad de `microroute_schedule_id + scheduled_start_at`. Ver [017](../../database/migrations/017_create_assignment.sql). | **Esquema disponible; API no implementada.** No hay módulo de asignaciones ni DTOs/controladores en Backend actual. El contrato de `GET`, `GET /:id` y `POST` de PR #144 es propuestan que aun no se  integra. | La interfaz de asignación puede necesitar seleccionar vehículo, conductor, cuadrilla y horario/microrruta según HU. | El DDL de `assignment` no guarda `crew_id`; puede derivarse de `driver.crew_id`, pero no conserva explícitamente la cuadrilla seleccionada. No hay estructura para compatibilidad conductor–vehículo ni restricciones que eviten solapamientos de recursos. Acordar si se deriva o se añade una relación, qué compatibilidad se valida y cómo se resuelven conflictos/concurrencia. | Diseñar API a partir de las columnas existentes; implementar validación transaccional de disponibilidad y conflictos solo tras acordar la regla. Proponer migración si HU exige persistir datos ausentes. No adoptar el payload de PR #144 como aprobado. | Confirmar datos requeridos por el flujo de asignación y validar que cada campo tenga correspondencia acordada; no enviar `crewId` hasta resolver si se persiste o deriva. |
| **HU11 — Segundo recorrido / capacidad** | `vehicle.capacity_yd3` permite identificar capacidad en yardas cúbicas; cada asignación guarda vehículo, horario y rango. No existe columna explícita de secuencia de recorrido ni una relación padre/recorrido adicional. Ver [007](../../database/migrations/007_create_vehicle.sql) y [017](../../database/migrations/017_create_assignment.sql). | **Esquema disponible parcialmente; operación pendiente.** No existe API de asignaciones ni regla implementada para generar un segundo recorrido. | La interfaz puede requerir mostrar dos recorridos de un vehículo en una jornada y diferenciarlos. | Acordar si dos asignaciones distintas con horarios diferentes bastan o si se debe persistir número de recorrido/relación entre viajes. Definir cómo se identifica que una capacidad corresponde a 7 yd³ | Implementar la regla con el modelo acordado; si se necesita agrupación o número de viaje, tramitar primero el cambio de esquema. | Confirmar qué distinción visual y datos son necesarios para operar y reportar los recorridos; no inventar campos como `tripNumber` antes de aprobación. |
| **HU12 — Auditoría de asignaciones** | Existe `assignment_log` con `entity_id`, `actor_id`, acción, snapshots JSONB `old`/`new`, IP y fecha. El trigger de asignaciones usa `fn_audit_log()`. La función lee `app.current_user_id` y `app.request_ip`; esos valores pueden quedar nulos si la aplicación no los establece. Ver [026](../../database/migrations/026_create_assignment_log.sql) y [trigger](../../database/triggers/017_trigger_assignment.sql). | **Auditoría SQL disponible; integración/API pendiente.** No hay módulo de asignaciones ni consulta HTTP de historial. No está comprobado que el Backend configure el contexto PostgreSQL requerido para atribuir actor/IP. | La interfaz puede necesitar consultar cambios, usuario responsable y fecha, conforme a HU. | Acordar qué roles pueden consultar auditoría, retención y datos expuestos; asegurar que el servicio establezca el contexto de actor/IP en la misma transacción de escritura. Definir el endpoint de consulta solo después de acordar autorización y filtros. | Implementar el contexto de auditoría y una consulta del historial protegida por rol; cubrir trazabilidad y permisos con pruebas. | Confirmar las vistas y filtros requeridos para el historial; respetar permisos y no mostrar snapshots o datos que el contrato excluya. |
| **Transversal — Seguimiento GPS** | Existe `vehicle_position` con `assignment_id`, `geom POINT` SRID 4326 y `recorded_at`. Ver [018](../../database/migrations/018_create_vehicle_position.sql). | **Esquema disponible; sin handlers GPS.** `SeguimientoController` es estructura inicial y no declara endpoints de captura ni consulta. | Si las pantallas requieren ubicación, deben consumir un contrato aún pendiente; no se presupone que el GPS esté disponible por existir la tabla. | Definir emisor/frecuencia de posiciones, validación espacial, consulta por asignación/tiempo, autenticación y retención conforme a HU y esquema. | Definir e implementar captura/consulta después de acordar protocolo, controles y permisos. | Confirmar qué pantalla muestra ubicación, frecuencia/latencia aceptable y comportamiento cuando no hay posiciones. |
| **Transversal — Health** | No depende de una entidad de negocio; comprueba aplicación y conexión a PostgreSQL. | **Implementado.** `GET /health` devuelve `{"status":"ok","service":"vintra-backend"}`. `GET /health/db` devuelve `status`, `database` y `time` al conectarse; ante falla responde HTTP 500 con `{"status":"error","database":"disconnected"}`. Ambos son públicos. | El cliente puede mostrar disponibilidad del servicio/BD; esto no equivale a una API de datos funcional. | Mantener ambos contratos separados y no interpretar el health check como prueba de disponibilidad de cada módulo. | Documentar el formato actual y mantener pruebas de disponibilidad. | Consumirlo solo para estado técnico; no usarlo como sustituto de consultas de negocio. |

## Resumen de operaciones HTTP vigentes

En los recursos de personal y cuadrillas, el controlador aplica
`ValidationPipe` con `whitelist`, `forbidNonWhitelisted` y `transform`. Las
listas no tienen paginación implementada; usan filtros simples y ordenan por
`createdAt` e `id`. Las respuestas son entidades serializadas directamente.
Las bajas HTTP `DELETE` son bajas lógicas (`isActive: false`), no borrado físico.

| Recurso implementado | Operaciones | Entrada/filtros comprobados | Autorización actual |
| --- | --- | --- | --- |
| Conductores | `POST/GET /api/v1/personal/drivers`, `GET/PATCH/DELETE /api/v1/personal/drivers/:id` | Creación: `userAccountId`, `crewId?`, `startedAt?`. Listado: `isActive?`, `crewId?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Integrantes | `POST/GET /api/v1/personal/crew-members`, `GET/PATCH/DELETE /api/v1/personal/crew-members/:id` | Creación: `fullName`, `crewId?`. Listado: `isActive?`, `crewId?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Cuadrillas | `POST/GET /api/v1/cuadrillas`, `GET/PATCH/DELETE /api/v1/cuadrillas/:id` | Creación: `name`. Listado: `isActive?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Health | `GET /health`, `GET /health/db` | Sin body. | Público. |

`main.ts` configura el prefijo global `/api/v1` para las rutas de negocio; por
eso la matriz y OpenAPI muestran las rutas públicas completas. `/health` y
`/health/db` permanecen fuera del prefijo. La issue #66 continúa siendo
referencia para el envelope común de respuesta y el formato de errores. En las
rutas protegidas, Frontend necesita un JWT, pero el flujo HTTP de autenticación
no está implementado todavía; esta es una dependencia de integración pendiente.

## Propuesta de endpoints para pantallas y flujos sin API

Las rutas de esta sección son **propuestas**, no endpoints disponibles. Sus
requests y responses están descritos en [`openapi.yaml`](../openapi.yaml) con
`x-vintra-status: proposed`. Los campos persistidos parten de las migraciones
SQL; los componentes Frontend se usan para identificar filtros, acciones y
datos mostrados. Si la pantalla pide algo que el esquema no puede guardar, se
señala el bloqueo en lugar de simular compatibilidad.

| HU / pantalla actual | Propuesta de endpoints | Request y response objetivo | Base de datos e historia | Diferencia / condición para integrar |
| --- | --- | --- | --- | --- |
| **HU1 — LoginPage / perfiles** | `POST /auth/login`, `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout`. `POST /auth/password-reset-requests` y `POST /auth/password-resets` solo si la HU confirma recuperación. | Login candidato: `{email, password}`; respuesta con `accessToken`, `refreshToken` y usuario/roles. `GET /auth/me` devuelve identidad y perfiles derivados de `profile`. | `LoginDto` ya valida email y contraseña; existen `session`, `password_reset_token` y DTOs de recuperación. | `AuthController` no tiene handlers. La pantalla dice “Usuario o correo”, pero el DTO acepta email solamente; el selector de rol en el login es una simulación y el rol debe salir de `profile`. La recuperación no aparece en la pantalla actual. `CITIZEN` no existe en el enum SQL. |
| **HU1/HU4 — PeoplePanel (personas y roles)** | `GET /users?q&userRole&isActive`, `POST /users`, `GET /users/:id`, `PATCH /users/:id`, `POST /users/:id/profiles`. | Alta candidata: documento/tipo, nombre/apellido, email, teléfono, estado y rol; respuesta como cuenta con su perfil. Actualización cambia datos o estado según permisos. | `user_account` requiere documento, tipo, nombres y `pwd_hash`; `profile` mantiene `ADMIN`, `OP`, `DRIVER`. | `UsersController` y `ProfileController` no tienen handlers. La pantalla envía un nombre completo, no separa nombre/apellido, no recoge email y permite teléfono opcional. `CreateUserDto` actual exige email, teléfono y nombres separados; el alta debe resolver contraseña/invitación y creación atómica del perfil. SQL además separa `user_status` e `is_active`, mientras el Frontend solo muestra un estado. |
| **HU4 — PeoplePanel (formar cuadrillas)** | `PUT /cuadrillas/:id/members`; los CRUD de `/cuadrillas` y `/personal/crew-members` ya implementados permanecen como están. | Request candidato: `{memberAccountIds: [UUID]}`; respuesta con integrantes e identidad/rol de cada persona. | La pantalla selecciona personas por ID y muestra sus nombres/roles. | **Bloqueado por esquema:** `crew_member` solo guarda `full_name` y `crew_id`; no tiene FK a `user_account`. Hace falta decidir/agregar una relación o adaptar el flujo a miembros independientes antes de aprobar el DTO. No se debe fingir que los IDs seleccionados ya se persisten. |
| **HU2/HU3 — FleetPanel** | `GET /vehicle-types`, `GET /vehicles?plate&vehicleStatus&vehicleTypeId&isActive`, `POST /vehicles`, `GET /vehicles/:id`, `PATCH /vehicles/:id`. | Alta candidata: `vehicleTypeId`, `vehicleStatus`, `plate`, `capacityKg`, `capacityYd3`, `isActive`; lista incluye esos campos y filtros. | `vehicle_type` y `vehicle` definen catálogo, placa única, enum de estados y capacidades `NUMERIC NOT NULL CHECK >= 0`. | No hay handlers de vehículos ni catálogo. El Frontend usa tipos y estados hard-coded; mapea Disponible→`AVAILABLE`, En operación→`IN_USE`, Mantenimiento→`MAINTENANCE`, Inhabilitado→`OUT_OF_SERVICE`. La UI permite capacidad vacía y exige `> 0`, pero SQL exige valor y acepta `0`; debe acordarse/ajustarse. La UI normaliza placa; SQL no fija el algoritmo. |
| **HU7/HU8 — RoutePanel (macrorrutas y microrrutas)** | `GET/POST /macrorutas`, `GET/POST /microrutas`; `GET /barrios` para catálogos/consulta. | Macrorruta: `{code,name,geom}`; microrruta: `{macrorouteId,code,name,geom}`; respuestas incluyen IDs y geometrías GeoJSON de lectura. | `macroroute` y `microroute` requieren `code`, `name` y `MULTILINESTRING` SRID 4326; la microrruta también requiere `macroroute_id`. | Los formularios actuales solo piden nombre y, para microrruta, macrorruta. No recogen código ni geometría; se debe acordar captura, importación o carga de geometrías antes de implementar POST. No cambiar el tipo geométrico del DDL para ajustarlo al mapa sin decisión de Base de Datos/producto. |
| **HU9 — RoutePanel (barrios por microrruta)** | `GET /microrutas/:id/barrios`, `PUT /microrutas/:id/barrios`. | Reemplazo ordenado candidato: `{items:[{neighborhoodId,orderVisit}]}`; lectura devuelve barrio y orden. | `microroute_neighborhood` guarda `microroute_id`, `neighborhood_id` y `order_visit`; el orden es >0 y único por microrruta. | La pantalla muestra actualmente un estado vacío y no incluye control para asignar/reordenar barrios. Además de los handlers, Frontend necesita confirmar la interacción de edición. |
| **HU5 — RoutePanel y CitizenPanel (horarios)** | `GET /schedules?microrouteId&dayOfWeek&q`, `POST /schedules`. | Alta candidata: `{name,microrouteId,startTime,endTime,daysOfWeek:[1..7]}`; respuesta aplanada con nombre de microrruta, horas, días y estado. Un POST crea el horario y sus asociaciones por día en una transacción. | `schedule` guarda horas y `microroute_schedule` vincula microrruta, horario y día. La base exige `end_time > start_time` y día 1–7. | El formulario captura esos datos. El lector ciudadano está marcado “próximamente”; la lectura pública requiere aprobarse porque hoy el guard global exige JWT y no hay rol `CITIZEN`. Estos horarios no modelan turnos de trabajadores. |
| **HU5/HU6 — Turnos/disponibilidad del personal** | Candidato: `GET/PUT /drivers/:driverId/availability?from&to`. | El esquema JSON de intervalos se deja ilustrativo en OpenAPI, no como DTO aprobado. | `driver` tiene fechas de vinculación y `is_active`; `crew_member` tiene `is_active`. No existe una entidad de disponibilidad/turno por persona. | **Bloqueado por esquema e historia detallada:** la HU y Base de Datos deben acordar granularidad, recurrencia, excepciones y estados; luego crear migración. No reutilizar `schedule`/`microroute_schedule`, que son de rutas. |
| **HU10/HU11 — OperationsPanel (asignaciones)** | `GET /assignments` con filtros, `POST /assignments`, `GET/PATCH /assignments/:id`; `GET /assignments/me?date` para DriverPanel. | POST según DDL: `driverId`, `microrouteScheduleId`, `vehicleId`, `scheduledStartAt`, `scheduledEndAt` y estado inicial acordado. La respuesta incluye refs de cuadrilla, microrruta y vehículo para la tabla; un conflicto de recursos responde `409`. | `assignment` requiere conductor, `microroute_schedule`, vehículo, estado y rango. HU10 exige validar recursos/conflictos; HU11 pide permitir el segundo recorrido. | El formulario Frontend envía cuadrilla, microrruta, vehículo e inicio/fin, pero no conductor ni `microrouteScheduleId`. La tabla no persiste `crew_id`, y no hay regla que elija un conductor único de la cuadrilla. Debe decidirse si cambiar la UI, derivar IDs inequívocamente o modificar el esquema. La restricción SQL actual no evita todos los solapamientos. No añadir `tripNumber` sin confirmar una migración. |
| **HU12 — historial de asignación** | `GET /assignments/:id/history`. | Respuesta candidata: acción, `actorId`, snapshots `old`/`new`, IP y fecha; acceso restringido por rol. | `assignment_log` y trigger existen. La función lee `app.current_user_id` y `app.request_ip`. | No hay endpoint ni servicio que establezca el contexto de auditoría en las transacciones. Definir permisos y filtros; no exponer snapshots sin autorización. |
| **Seguimiento — OperationsPanel/MapPage/DriverPanel** | `GET /map-data?assignmentId&from&to`, `GET /assignments/:id/positions?from&to`, `POST /assignments/:id/positions`. | `map-data` proyecta `macroroutes`, `microroutes`, `neighborhoods` como GeoJSON FeatureCollections y `positions` con `assignmentId`, `lat`, `lng`, `recordedAt` y etiquetas opcionales. | `vehicle_position` persiste punto WGS84, asignación y fecha; geometrías de rutas/barrios existen en SQL. | No hay handlers GPS y las entidades TypeORM de rutas no mapean todas las geometrías. Definir dispositivo/emisor, frecuencia, retención y acceso por rol; el conductor solo debe consultar sus asignaciones y la ciudadanía no debe recibir posiciones por defecto. |
| **Resumen — OverviewPanel** | `GET /dashboard/summary?date`. | Proyección candidata: asignaciones del día, vehículos disponibles, cuadrillas, microrrutas y alertas de conflictos, vehículos detenidos y microrrutas sin horario. | Son datos agregados de vehículo, asignación, cuadrilla, ruta y horario; no requieren tabla adicional. | El `OverviewPanel` es el resumen usado por `App.jsx`; `AdminPanel.tsx` existe pero no está montado ahí. El Frontend calcula hoy métricas desde estado local. Definir zona horaria del “día operativo”, permisos y reglas para alertas; mantener el cálculo en servicio para que las cifras reflejen DB y validaciones del Backend. |

### Permisos candidatos derivados de la navegación

`CAN_MANAGE` y `navFor` del Frontend sugieren una primera matriz: `ADMIN`
administra flota, personal, rutas y operaciones; `OP` consulta flota, personal
y rutas y administra operaciones; `DRIVER` consulta solo sus recorridos. Estos
permisos son **propuestas de integración**, no autorización implementada. La
decisión final debe aprobarse contra HU y roles SQL. La pantalla ciudadana está
marcada “próximamente”; el acceso público a horarios requiere decisión expresa,
ya que `CITIZEN` no existe en el enum y las rutas protegidas requieren JWT.

## Responsabilidades para trabajar en paralelo

### Backend

- Entregar por historia el endpoint, método, ruta, DTO de entrada, respuesta
  exitosa, errores, códigos HTTP, validaciones, permisos y ejemplos.
- Mantener entidades, enums y reglas coherentes con migraciones y restricciones
  SQL; registrar explícitamente las brechas que requieren nueva migración.
- Informar qué está integrado, qué está implementado pero no desplegado y qué
  sigue propuesto.
- Proporcionar una especificación OpenAPI/Swagger cuando el equipo acuerde su
  uso y mantener `docs/openapi.yaml` alineado con el código y etiquetado por
  estado.

### Frontend

- Entregar las pantallas, formularios, acciones y datos que necesita mostrar o
  enviar para cada HU.
- Confirmar nombres, tipos y formatos del contrato propuesto; no asumir que el
  estado local o un nombre visual existe en el DDL.
- Confirmar el manejo del JWT, errores, estados de carga y datos vacíos una vez
  que Backend publique el contrato.
- Probar en conjunto cada flujo integrado y reportar diferencias reproducibles.

### Acuerdo conjunto

Backend define y documenta el contrato técnico a partir de HU y DDL; Frontend
comunica necesidades de pantalla y confirma que puede consumirlo. Ambos equipos
acuerdan nombres y formatos, validan ejemplos reales y ejecutan pruebas de
integración. Una diferencia del Frontend no modifica por sí sola el esquema ni
la regla funcional.

## Flujo de integración por funcionalidad

1. Seleccionar una HU y sus criterios de aceptación.
2. Identificar tablas, columnas, tipos y restricciones en migraciones integradas.
3. Comparar el estado de Backend con las necesidades de pantalla y registrar
   brechas; marcar explícitamente decisiones de esquema pendientes.
4. Resolver las decisiones de producto/Base de Datos antes de acordar campos que
   no existen en SQL.
5. Backend publica contrato y ejemplos; Frontend confirma consumo y estados de
   UI.
6. Implementar Backend con pruebas unitarias/integración y Frontend contra ese
   contrato, sin trabajar a partir de propuestas no integradas.
7. Ejecutar pruebas de integración entre ambos equipos y actualizar estado,
   errores y observaciones de esta matriz.

## Decisiones para la reunión, por prioridad

| Prioridad | Decisión | Por qué es necesaria |
| --- | --- | --- |
| **P0** | Confirmar que las migraciones SQL presentes en `develop` y asociadas a #115 son la línea base de implementación; aclarar qué diferencias con el diccionario quedan fuera de alcance. | Evita que API y pantallas se construyan contra un esquema distinto al que se ejecuta. Distinguir además código integrado de migraciones efectivamente aplicadas en cada entorno. |
| **P0** | Resolver el contrato común de API de la issue #66: prefijo/versionado, JSON, errores, códigos HTTP, fechas, paginación y OpenAPI. | Hoy existen respuestas directas de entidades en algunos módulos y no hay un formato común aprobado para todos. |
| **P0** | Definir autenticación y permisos, incluyendo cómo obtener el JWT y qué roles pueden usar cada operación. | El guard global requiere JWT en los recursos protegidos, pero el controlador de autenticación no tiene handlers; no se puede integrar una sesión real sin ese contrato. |
| **P0** | Decidir cómo modelar turnos y disponibilidad del personal de HU5–HU6. | Las tablas `schedule` y `microroute_schedule` programan rutas; el esquema no representa turnos laborales o disponibilidad por persona. |
| **P0** | Resolver la relación de cuadrilla en HU10 y las reglas de compatibilidad/conflictos de asignación. | `assignment` no guarda `crew_id`; tampoco hay compatibilidad conductor–vehículo ni restricciones de solapamiento para todos los recursos. |
| **P1** | Validar que el tipo espacial de macroruta (`MULTILINESTRING`) representa lo requerido por HU7; aprobar formato de geometría para HU7–HU9. | El formato de geometría es obligatorio en SQL y no debe deducirse de una pantalla o de contratos propuestos. |
| **P1** | Definir si HU11 requiere identificar explícitamente el número o relación entre recorridos. | El esquema permite varias asignaciones, pero no expresa por sí solo cuál es el primer/segundo recorrido. |
| **P1** | Completar trazabilidad de HU12: contexto de actor/IP y consulta autorizada del historial. | Las tablas y el trigger existen, pero sin contexto de aplicación los datos de actor/IP pueden quedar nulos y no hay endpoint de lectura. |
| **P1** | Acordar alcance y orden de implementación de vehículos, rutas, asignaciones y seguimiento según HU. | Hay tablas SQL para varias capacidades, pero no operaciones HTTP equivalentes en Backend. |

## Criterios de aceptación de la matriz

- Cada operación `implemented` de OpenAPI tiene un handler en el código
  integrado. Toda propuesta se identifica como `proposed`; si depende de datos o
  relaciones no presentes en el DDL, se marca además con el bloqueo y la
  migración necesaria.
- Las columnas, tipos, enums y restricciones se contrastan con las migraciones
  SQL; las diferencias con las HU se registran como brechas, no se ocultan.
- No se presenta una propuesta de vehículos, rutas, turnos, asignaciones, GPS,
  cuentas o agregados como disponible en runtime mientras no exista un handler
  integrado.
- La autenticación y los permisos se describen según guards y decoradores
  existentes, sin asumir que una pantalla o un rol de la UI prueba su
  implementación.
- Los equipos pueden actualizar responsable, estado, observaciones y decisiones
  pendientes después de cada acuerdo y prueba conjunta.
