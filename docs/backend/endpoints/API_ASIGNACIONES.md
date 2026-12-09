# Asignaciones

## Estado

El contrato v1 de asignaciones está aprobado en
[OpenAPI](../../openapi.yaml). Esta rama implementa los handlers para listar,
crear, consultar y actualizar asignaciones, así como el historial. Las
operaciones de posiciones siguen **pendientes de runtime**. La PR #144 no
reemplaza el contrato normativo: las implementaciones deben ajustarse a los
campos, roles y respuestas de OpenAPI.

## Endpoints contractuales

| Método | Ruta | Propósito | Roles | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/assignments` | Listar y filtrar asignaciones. | ADMIN, OP | Implementado en esta rama |
| POST | `/api/v1/assignments` | Crear una asignación. | ADMIN, OP | Implementado en esta rama |
| GET | `/api/v1/assignments/me` | Listar asignaciones del conductor autenticado. | DRIVER | Implementado en esta rama |
| GET | `/api/v1/assignments/{assignmentId}` | Consultar una asignación. | ADMIN, OP, DRIVER | Implementado en esta rama |
| GET | `/api/v1/assignments/{assignmentId}/work-order` | Consultar la orden operativa derivada de una asignación. | ADMIN, OP, DRIVER | Implementado en esta rama |
| PATCH | `/api/v1/assignments/{assignmentId}` | Actualizar estado o tiempos reales. | ADMIN, OP | Implementado en esta rama |
| GET | `/api/v1/assignments/{assignmentId}/history` | Consultar historial de cambios. | ADMIN, OP | Implementado en esta rama |
| GET | `/api/v1/assignments/{assignmentId}/positions` | Consultar posiciones registradas. | ADMIN, OP, DRIVER | Pendiente |
| POST | `/api/v1/assignments/{assignmentId}/positions` | Registrar posición del vehículo. | ADMIN, OP, DRIVER | Pendiente |

Los conductores solo pueden consultar asignaciones propias; el backend debe
resolver la identidad autenticada y no confiar en un UUID enviado por el
cliente. La autorización de posiciones sigue la misma comprobación de
propiedad. Las rutas con `assignmentId` requieren UUID.

`GET /assignments/me` acepta `date` opcional (`YYYY-MM-DD`), interpretada como
día de servicio en `America/Bogota`. El historial no admite filtros. La consulta
de posiciones admite `from` y `to` opcionales como date-time.

`GET /assignments/{assignmentId}/work-order` devuelve un `WorkOrder` dinámico
con la fecha/jornada y hora programadas, horas reales, conductor, vehículo,
cuadrilla e integrantes activos, microruta, macroruta, geometría GeoJSON y
barrios ordenados del recorrido. La respuesta se arma con las relaciones
actuales de `Assignment` y reutiliza la consulta existente de detalle de
microruta; no se persiste una orden aparte ni se vuelve a validar la
disponibilidad o los conflictos de recursos. Se permite consultar asignaciones
activas `SCHEDULED`, `IN_PROGRESS` y `COMPLETED`;
asignaciones `CANCELLED` o inactivas responden `409`. DRIVER conserva la
restricción de consultar únicamente asignaciones propias; las asignaciones no
existentes o fuera de su ámbito responden `404`.

## Datos y reglas de negocio

Para crear una asignación se requieren `driverId`, `microrouteScheduleId`,
`vehicleId`, `scheduledStartAt` y `scheduledEndAt`; el fin debe ser posterior al
inicio. El estado inicial siempre es `SCHEDULED`; si se envía
`assignmentStatus`, solo se acepta `SCHEDULED`. La respuesta deriva los datos de
cuadrilla, microruta y vehículo de sus relaciones; `crewId` y `microrouteId` no
sustituyen los IDs requeridos por la solicitud.
La creación requiere ventanas `isAvailable: true` que cubran todo el intervalo
para el conductor y cada integrante activo de su cuadrilla derivada; si falta
alguna, responde `409`. La verificación ocurre dentro de la misma transacción
que bloquea los recursos.

`GET /assignments` filtra opcionalmente por `from`, `to`, `crewId`, `driverId`
(id del conductor, no de su cuenta), `vehicleId` y `microrouteId`. Cada
asignación incluye `driver: { id, fullName }` con el nombre de la cuenta del
conductor, para que `OP` lo identifique sin consultar `GET /users`. Las escrituras deben detectar conflictos de recursos de
forma transaccional y responder `409` cuando corresponda.
La respuesta puede reportar `CREW_OVERLAP`, `DRIVER_OVERLAP`,
`MICROROUTE_OVERLAP` y `VEHICLE_OVERLAP`; esos datos se derivan del estado
actual y no se aceptan como verdad enviada por el cliente. Una microruta no se
puede asignar a dos recursos en ventanas temporales solapadas.

`PATCH` admite los campos contractuales de `UpdateAssignment`; requiere al
menos un campo. El historial usa `assignment_log`. Para posiciones, `lat` debe
estar entre -90 y 90, `lng` entre -180 y 180 y `recordedAt` debe ser ISO 8601
con zona horaria.

La estructura completa de requests/responses y los errores por operación están
en [OpenAPI](../../openapi.yaml). Los errores de negocio siguen
[API_SPECIFICATION.md](../../API_SPECIFICATION.md). El modelo y las claves
foráneas se documentan en el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
