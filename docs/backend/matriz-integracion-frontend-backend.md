# Matriz de adaptación e integración Frontend–Backend

## Propósito

Este documento organiza la integración de VINTRA por historias de usuario
(HU1–HU12) y compara el contrato API definitivo con las migraciones SQL de
[`database/migrations/`](../../database/migrations/), el código Backend y las
pantallas actuales. No sustituye ni reabre el contrato publicado en
[`docs/openapi.yaml`](../openapi.yaml).

La matriz muestra qué operaciones están disponibles, cuáles tienen contrato pero
esperan implementación y qué componentes deben adaptarse después de integrar la
versión `1.0.0`. Las historias y el DDL aportan las reglas funcionales y de
persistencia; para nombres, rutas, payloads, errores, seguridad y versionado,
OpenAPI v1 es la fuente normativa. Los cambios incompatibles requieren revisar
y versionar el contrato antes de modificar una PR de implementación.

## Fuentes y autoridad

Para distinguir contrato, reglas funcionales, persistencia y disponibilidad se
aplica este orden:

1. **OpenAPI v1.0.0:** define rutas, métodos, campos, respuestas, errores,
   seguridad y compatibilidad entre Backend y Frontend.
2. **Historias HU1–HU12:** definen el comportamiento funcional esperado.
3. **DDL integrado en `develop`:** las migraciones SQL determinan tablas,
   columnas, tipos, relaciones, valores enumerados y restricciones persistidas.
   Se usa como línea base el esquema asociado a la PR [#115](https://github.com/Univalle-P-I/VINTRA/pull/115).
4. **Código Backend integrado:** determina qué operaciones y validaciones están
   efectivamente disponibles en la API.
5. **Frontend:** evidencia pantallas, interacciones y necesidades de consumo.
   Se revisan `LoginPage`, `PeoplePanel`, `FleetPanel`, `RoutePanel`,
   `OperationsPanel`, `RolePanels`, `OverviewPanel`, `MapView` y el estado local
   de `store.tsx`. El Frontend ayuda a definir proyecciones y detectar brechas;
   no reemplaza las historias ni define el modelo de datos.

Cuando la pantalla o una implementación no coincide con OpenAPI, se adapta esa
PR/ticket al contrato. Si la implementación necesita una relación que el DDL no
contiene, su PR agrega la migración requerida manteniendo el payload publicado.
Una migración en el repositorio no demuestra que se haya ejecutado en cada
entorno; `synchronize` está desactivado y el despliegue se verifica por separado.

## Estados usados

- **Implementado en Backend:** existe una operación ejecutable en el código
  integrado.
- **Esquema disponible:** hay tablas o restricciones SQL, pero no una operación
  HTTP equivalente.
- **Contrato definido, handler pendiente:** OpenAPI fija la operación aunque no
  esté disponible en runtime. La ruta y el payload son definitivos.
- **Pendiente de definición:** la historia requiere una regla o dato que el DDL
  y el código actuales no resuelven.
- **Pendiente de implementación:** el esquema y el comportamiento están
  suficientemente definidos, pero falta desarrollar el recurso Backend.
- **Migración de implementación requerida:** el contrato fija el request/response;
  la PR que lo implemente incorpora la estructura de persistencia necesaria.

## Matriz por historia de usuario

| HU / módulo | Persistencia y arquitectura | Consecuencia para implementar el contrato v1 |
| --- | --- | --- |
| **HU1 — Usuarios y autenticación** | `user_account`, `profile`, `session` y `password_reset_token` están en las migraciones [001](../../database/migrations/001_create_user_account.sql)–[004](../../database/migrations/004_create_password_reset_token.sql). Los roles persistidos son `ADMIN`, `OP` y `DRIVER`. | OpenAPI fija login por email, sesiones Bearer y usuarios/perfiles. Los handlers están pendientes; las PR de autenticación deben seguir esas rutas, esquemas y roles. |
| **HU2/HU3 — Vehículos** | `vehicle` usa `vehicle_type_id`, enum `vehicle_status`, `plate CHAR(6)` única y capacidades `NUMERIC NOT NULL CHECK >= 0`. Ver [006](../../database/migrations/006_create_vehicle_type.sql) y [007](../../database/migrations/007_create_vehicle.sql). | OpenAPI fija placa canónica de seis caracteres, ambas capacidades obligatorias (cero permitido), estados SQL y arreglos sin paginación. La UI y los handlers pendientes deben adaptarse. |
| **HU4 — Personal y cuadrillas** | `driver` referencia una cuenta y puede referenciar una cuadrilla; `crew_member` solo persiste nombre y cuadrilla, sin FK a cuenta. Ver [014](../../database/migrations/014_create_crew.sql), [015](../../database/migrations/015_create_crew_member.sql) y [016](../../database/migrations/016_create_driver.sql). | Los CRUD actuales siguen el contrato publicado. La operación contractual de composición por `memberAccountIds` requiere que su PR incorpore la relación/migración; no se cambia el payload por la limitación del DDL actual. |
| **HU5 — Horarios de ruta** | `schedule` y `microroute_schedule` relacionan horas de operación con microrrutas y días 1–7; no representan turnos laborales. Ver [011](../../database/migrations/011_create_schedule.sql) y [012](../../database/migrations/012_create_microroute_schedule.sql). | `GET/POST /schedules` está definido para `ADMIN`/`OP` y requiere JWT. No se expone lectura pública para ciudadanía en v1. |
| **HU6 — Disponibilidad de personal** | `staff_availability` y su auditoría se crean en [038](../../database/migrations/038_create_staff_availability.sql) y [039](../../database/migrations/039_create_staff_availability_log.sql). | `GET/PUT` de disponibilidad de conductores e integrantes está implementado con ventanas ISO 8601 inclusivas/exclusivas y no solapadas. La asignación exige cobertura disponible para el conductor y cada miembro activo de su cuadrilla. |
| **HU7–HU9 — Rutas y barrios** | Macrorutas, microrrutas y barrios usan geometrías PostGIS en SRID 4326; las relaciones guardan el orden positivo de visita. Ver migraciones [008](../../database/migrations/008_create_macroroute.sql), [009](../../database/migrations/009_create_microroute.sql), [010](../../database/migrations/010_create_btura_neighborhood.sql) y [013](../../database/migrations/013_create_microroute_neighborhood.sql). | OpenAPI define GeoJSON para lectura/escritura y fija los métodos disponibles en v1. Los formularios deben aportar códigos y geometrías; no se agregan métodos/campos por separado en PRs futuras. |
| **HU10/HU11 — Asignaciones** | `assignment` referencia conductor, horario de microrruta y vehículo con intervalo programado; no persiste `crew_id` ni `tripNumber`. Ver [017](../../database/migrations/017_create_assignment.sql). | OpenAPI requiere esos tres IDs y el intervalo; la cuadrilla se deriva del conductor. Las PRs de Backend/Frontend adaptan selección y validaciones de conflicto al contrato; v1 no admite `crewId` ni `tripNumber`. |
| **HU12 — Auditoría** | `assignment_log` y su trigger guardan acción, snapshots, actor e IP; el servicio debe establecer el contexto PostgreSQL de actor/IP dentro de la transacción. Ver [026](../../database/migrations/026_create_assignment_log.sql) y [trigger](../../database/triggers/017_trigger_assignment.sql). | `GET /assignments/{assignmentId}/history` está definido para `ADMIN`/`OP`. Su implementación aplica esa autorización y propaga el contexto auditado sin ampliar la respuesta publicada. |
| **Transversal — Health** | No usa entidades de negocio; consulta proceso y conexión a PostgreSQL. | `GET /health` y `/health/db` son públicos, permanecen fuera de `/api/v1` y conservan sus respuestas de infraestructura, separadas del envelope de errores de negocio. |

## Resumen de operaciones HTTP vigentes

En los recursos de personal y cuadrillas, el controlador aplica
`ValidationPipe` con `whitelist`, `forbidNonWhitelisted` y `transform`. Las
listas no tienen paginación implementada; usan filtros simples y ordenan por
`createdAt` e `id`. Las respuestas son entidades serializadas directamente.
Las bajas HTTP `DELETE` son bajas lógicas (`isActive: false`), no borrado físico.
La marca `implemented` en OpenAPI solo confirma que existe un handler; la
conformidad completa con roles, códigos y errores del contrato v1 aún requiere
verificación e implementación en las PR correspondientes.

| Recurso implementado | Operaciones | Entrada/filtros comprobados | Autorización actual |
| --- | --- | --- | --- |
| Conductores | `POST/GET /api/v1/personal/drivers`, `GET/PATCH/DELETE /api/v1/personal/drivers/:id` | Creación: `userAccountId`, `crewId?`, `startedAt?`. Listado: `isActive?`, `crewId?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Integrantes | `POST/GET /api/v1/personal/crew-members`, `GET/PATCH/DELETE /api/v1/personal/crew-members/:id` | Creación: `fullName`, `crewId?`. Listado: `isActive?`, `crewId?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Cuadrillas | `POST/GET /api/v1/cuadrillas`, `GET/PATCH/DELETE /api/v1/cuadrillas/:id` | Creación: `name`. Listado: `isActive?`. UUID en `:id`. | JWT requerido por guard global; el controlador no declara roles específicos. |
| Health | `GET /health`, `GET /health/db` | Sin body. | Público. |

`main.ts` configura el prefijo global `/api/v1` para las rutas de negocio; por
eso la matriz y OpenAPI muestran las rutas públicas completas. `/health` y
`/health/db` permanecen fuera del prefijo. El contrato común v1.0.0 de la
issue #66 está definido en [`openapi.yaml`](../openapi.yaml) y
[`API_SPECIFICATION.md`](../API_SPECIFICATION.md). Es la fuente normativa para
rutas, payloads, errores, versionado, seguridad y paginación. Las PR/tickets de
implementación posteriores deben ajustarse a ella; una diferencia requiere
actualizar y versionar primero el contrato. `x-vintra-implementation-status`
indica únicamente si la operación está disponible en runtime. El flujo HTTP de
autenticación aún no tiene handlers, pero su contrato ya está definido.

## Operaciones contratadas pendientes de implementación

Las rutas de esta sección tienen contrato definitivo, pero todavía no tienen
handlers disponibles en Backend. Sus requests, responses, errores, seguridad y
validaciones se describen en [`openapi.yaml`](../openapi.yaml) con
`x-vintra-implementation-status: pending`. Las implementaciones y pantallas
deben ajustarse a esos esquemas. Si se requiere una migración para hacerlos
posibles, debe incluirse en la PR de implementación; no se cambia el contrato
por una diferencia de la UI o una implementación pendiente.

| HU / pantalla | Operaciones y contratos normativos de OpenAPI v1 | Disponibilidad y ajuste obligatorio |
| --- | --- | --- |
| **HU1 — LoginPage / perfiles** | `POST /auth/login`, `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/password-reset-requests` y `POST /auth/password-resets`; schemas `Login`, `AuthSession`, `RefreshRequest`. Login usa email; roles salen del perfil de la cuenta. | Todas las operaciones están pendientes de handler. Frontend debe enviar email, no usuario libre ni rol seleccionado. Refresh rota el par de tokens y el uso de un token revocado/expirado responde `401`. |
| **HU1/HU4 — Usuarios y perfiles** | `GET/POST /users`, `GET/PATCH /users/{userId}`, `POST /users/{userId}/profiles`; schemas `CreateUser`, `UpdateUser`, `User`, `Profile`. | Pendientes. Frontend debe usar `documentType`, `documentId`, nombres separados, email, `userRole`, `userStatus` e `isActive` según esquema. La creación no envía contraseña ni hash; la cuenta debe iniciar credencial mediante el flujo de recuperación. |
| **HU2/HU3 — Flota** | `GET/POST /vehicles`, `GET/PATCH /vehicles/{vehicleId}`, `GET /vehicle-types`; schemas `CreateVehicle`, `UpdateVehicle`, `Vehicle`, `VehicleType`. | Pendientes. Placa canónica de seis caracteres en mayúscula; ambas capacidades son obligatorias y aceptan cero; estados corresponden al enum SQL. Frontend debe adaptar el formulario actual y enviar filtros definidos por OpenAPI. |
| **HU4 — Personal y cuadrillas** | Operaciones actuales `GET/POST /personal/drivers`, `GET/PATCH/DELETE /personal/drivers/{id}`, equivalentes `/personal/crew-members` y CRUD `/cuadrillas`. Contrato adicional `PUT /cuadrillas/{id}/members` con `memberAccountIds`. | Los CRUD indicados figuran `implemented`; confirmar su conformidad con OpenAPI y envelope común. La composición de miembros está pendiente y requiere una migración que relacione cuentas con integrantes; la request/response ya están fijadas y no se sustituyen por nombres enviados por la UI. |
| **HU5 — Horarios de ruta** | `GET/POST /schedules`; filtros y schemas `CreateSchedule`, `Schedule`. Solo `ADMIN` y `OP`; requieren Bearer JWT. | Pendientes. Se refieren a horarios de microrruta, no a turnos laborales. El panel ciudadano no obtiene acceso público en v1. |
| **HU5/HU6 — Disponibilidad del personal** | `GET/PUT /drivers/{driverId}/availability?from&to` y `/crew-members/{crewMemberId}/availability?from&to`; schemas `Availability` y `CrewMemberAvailability`. | Implementadas. `PUT` reemplaza ventanas dentro del rango; `POST /assignments` rechaza si el conductor o cualquier miembro activo de su cuadrilla carece de cobertura disponible para todo el intervalo. No se inventan recurrencias ni requisitos mínimos de integrantes. |
| **HU7/HU8 — Macrorrutas y microrrutas** | `GET/POST /macrorutas`, `GET /macrorutas/{id}`, `GET/POST /microrutas`, `GET /microrutas/{id}`; schemas `CreateMacroroute`, `CreateMicroroute`, `Macroroute`, `Microroute`, `MicrorouteDetail`. Geometrías GeoJSON en SRID 4326. | Implementadas y declaradas en OpenAPI: lecturas `ADMIN`/`OP`, escrituras `ADMIN`; listas y detalles devuelven nombres contractuales, geometría y estado, con filtros `isActive` y `macrorouteId` según recurso. No agregar PATCH/DELETE sin versionar el contrato. |
| **HU9 — Barrios por microrruta** | `GET /barrios`, `GET /barrios/{id}`, `GET/PUT /microrutas/{id}/barrios`; `Neighborhood`, `NeighborhoodOrder` y `MicrorouteNeighborhood`. | Implementadas y declaradas en OpenAPI: lectura de barrios y asociaciones para `ADMIN`/`OP`, reemplazo solo para `ADMIN`. `PUT` recibe `items` con `neighborhoodId` y `orderVisit`, y devuelve asociaciones contractuales. El seeder local usa geometrías sintéticas, no límites oficiales. |
| **HU10/HU11 — Asignaciones** | `GET/POST /assignments`, `GET /assignments/me?date`, `GET/PATCH /assignments/{assignmentId}`; schemas `CreateAssignment`, `UpdateAssignment`, `Assignment`. | Pendientes. La creación requiere `driverId`, `microrouteScheduleId`, `vehicleId` y rango temporal; no acepta `crewId` ni `tripNumber`. La cuadrilla se deriva del conductor. Frontend y las PR de HU10/HU11 deben adaptar sus formularios; las reglas de conflicto responden `409`. |
| **HU12 — Historial de asignación** | `GET /assignments/{assignmentId}/history`; schema `AssignmentLog`. Acceso `ADMIN`/`OP`. | Pendiente. La implementación debe establecer contexto de actor/IP para la auditoría SQL y aplicar el permiso definido; los snapshots no amplían el contrato. |
| **Seguimiento — Mapa y posiciones** | `GET /map-data`, `GET/POST /assignments/{assignmentId}/positions`; schemas `MapData`, `Position`, `CreatePosition`. | Pendientes. Drivers solo consultan y envían posiciones de sus propias asignaciones; la autorización no se resuelve con el UUID de la ruta. Frontend usa WGS84 y las ventanas de consulta descritas en OpenAPI. |
| **Resumen — OverviewPanel** | `GET /dashboard/summary?date`; schema `DashboardSummary`; fecha del servicio interpretada en `America/Bogota`. | Pendiente. `ADMIN`/`OP` consultan datos consolidados; Frontend debe reemplazar métricas locales por la respuesta definida al implementar la integración. |

### Permisos normativos de v1

Los únicos roles de v1 son `ADMIN`, `OP` y `DRIVER`, según el enum SQL. Cada
operación protegida declara sus roles en `x-vintra-roles`; las operaciones
públicas se marcan explícitamente con `security: []`. `/health`, login, refresh
y recuperación son públicas. `CITIZEN` no existe en v1. La política es
normativa aunque aún falten handlers o guards en runtime; las PRs
implementadoras deben cumplirla sin crear permisos alternativos.

## Responsabilidades para trabajar en paralelo

### Backend

- Implementar por historia la operación y los contratos de entrada, respuestas,
  errores, validaciones y permisos ya definidos en OpenAPI.
- Mantener entidades, enums y reglas coherentes con migraciones y restricciones
  SQL; registrar explícitamente las brechas que requieren nueva migración.
- Informar qué handler está integrado y qué operación contractual falta por
  implementar; `docs/openapi.yaml` ya es normativo y distingue disponibilidad
  runtime con `x-vintra-implementation-status`.

### Frontend

- Entregar las pantallas, formularios, acciones y datos que necesita mostrar o
  enviar para cada HU.
- Adaptar nombres, tipos, formatos, rutas y permisos a `docs/openapi.yaml`; no
  asumir que el estado local o un nombre visual existe en el contrato.
- Manejar JWT, errores, estados de carga y datos vacíos conforme al contrato; los
  handlers se integran cuando Backend los entregue.
- Probar en conjunto cada flujo integrado y reportar diferencias reproducibles.

### Acuerdo conjunto

OpenAPI v1 define el contrato técnico y sus ejemplos. Backend, Frontend y PRs
posteriores lo implementan sin crear rutas o payloads alternativos. Frontend
registra en el issue #66 la operación que validó, el resultado y cualquier
ajuste pendiente. La issue no se marca completa antes de esa confirmación.

## Flujo de integración por funcionalidad

1. Seleccionar una HU y sus criterios de aceptación.
2. Identificar tablas, columnas, tipos y restricciones en migraciones integradas.
3. Comparar el estado de Backend con las necesidades de pantalla y registrar
   brechas; marcar explícitamente decisiones de esquema pendientes que no estén
   resueltas por el contrato.
4. Si una operación contractual necesita datos aún ausentes del SQL, agregar la
   migración en su PR de implementación y conservar el payload v1.
5. Backend y Frontend implementan el contrato v1 integrado; Frontend registra
   en #66 la operación probada, resultado y ajustes pendientes.
6. Si aparece una incompatibilidad necesaria, se modifica y versiona el
   contrato antes de cambiar la implementación o el cliente.
7. Ejecutar pruebas de integración entre ambos equipos y actualizar estado,
   errores y observaciones de esta matriz.

## Trabajo posterior a la integración del contrato

| Prioridad | Decisión | Por qué es necesaria |
| --- | --- | --- |
| **P0** | Adaptar las PRs/tickets de Backend y Frontend al contrato v1.0.0 al integrarse #66. | OpenAPI ya fija rutas, payloads, errores, fechas, paginación y roles; la disponibilidad de runtime se sigue por separado. |
| **P0** | Implementar autenticación y autorización por rol según OpenAPI v1. | El guard JWT existe, pero faltan handlers de sesión y guards por operación. Es trabajo de implementación posterior, no una definición pendiente del contrato. |
| **P0** | Ratificar reglas adicionales de composición mínima de cuadrilla, si se requieren. | La disponibilidad se valida para los miembros activos; la regla actual no inventa un mínimo de integrantes por cuadrilla. |
| **P0** | Implementar asignaciones transaccionales, conflictos `409` y cuadrilla derivada del conductor. | `assignment` no guarda `crew_id`; el contrato ya define cómo se representa la cuadrilla. La implementación debe prevenir conflictos de concurrencia y respetar el payload publicado. |
| **P1** | Implementar captura de geometría v1 en las pantallas de HU7–HU9 y mapear el GeoJSON a PostGIS. | OpenAPI fija GeoJSON WGS84; la migración de la operación debe respetar el tipo espacial de la base y no cambiar el payload publicado. |
| **P1** | Adaptar HU11 y la interfaz para representar recorridos mediante las asignaciones y rangos horarios de v1. | El contrato no contiene `tripNumber`; las PR/tickets que lo requieran deben ajustarse a v1 y no inventar un campo paralelo. |
| **P1** | Completar trazabilidad de HU12: contexto de actor/IP y consulta autorizada del historial. | Las tablas y el trigger existen, pero sin contexto de aplicación los datos de actor/IP pueden quedar nulos y no hay endpoint de lectura. |
| **P1** | Acordar alcance y orden de implementación de vehículos, rutas, asignaciones y seguimiento según HU. | Hay tablas SQL para varias capacidades, pero no operaciones HTTP equivalentes en Backend. |

## Criterios de aceptación de la matriz

- `implemented` indica presencia de handler, no conformidad completa con el
  contrato; `pending` indica que la operación es normativa aunque no se pueda
  invocar aún. Las PR de implementación incluyen las migraciones necesarias.
- Las columnas, tipos, enums y restricciones se contrastan con las migraciones
  SQL; las diferencias con las HU se registran como brechas, no se ocultan.
- No se presenta una operación como disponible en runtime mientras su estado
  sea `pending`. La ruta y payload que debe implementar siguen siendo los de
  OpenAPI v1.
- La autenticación y los permisos se describen según guards y decoradores
  existentes, sin asumir que una pantalla o un rol de la UI prueba su
  implementación.
- Los equipos pueden actualizar responsable, estado, observaciones y decisiones
  pendientes después de cada acuerdo y prueba conjunta.
