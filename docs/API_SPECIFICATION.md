# Contrato API común de VINTRA

**Estado:** Aprobado como contrato canónico de la versión `1.0.0`
**Issue:** [#66](https://github.com/Univalle-P-I/VINTRA/issues/66) · **OpenAPI:** [`openapi.yaml`](./openapi.yaml)

## Fuente de verdad y alcance

[`openapi.yaml`](./openapi.yaml) define las rutas, métodos, parámetros, cuerpos,
respuestas y esquemas de la API v1. Este documento fija las reglas comunes que
aplican a todas esas operaciones. Ambos documentos son normativos: los tickets,
el Frontend y las PR posteriores deben ajustarse a ellos después de integrar
este contrato. No se deben introducir rutas ni campos alternativos en una
implementación.

`x-vintra-implementation-status` solo informa si el handler está integrado en
Backend. `implemented` significa disponible en runtime; `pending` significa
que la operación ya tiene contrato y debe implementarse conforme a él. Ese
estado no convierte el contrato en una propuesta.

La versión `1.0.0` usa OpenAPI `3.1.0`, JSON y se alinea con el stack Backend de
VIN-002 presente en este repositorio: Node.js/NestJS, PostgreSQL y TypeORM. Los
nombres públicos son `camelCase` y no
exponen nombres de columnas SQL ni entidades internas. Los identificadores de
recursos persistidos son UUID. Los valores y restricciones de dominio se
contrastan con las migraciones y enums SQL vigentes; cuando una operación
requiera una migración, la PR que la implemente debe incluirla sin cambiar el
contrato publicado.

## Rutas y versionado

- Todas las rutas de negocio comienzan con `/api/v1`; NestJS agrega el prefijo
  global una sola vez.
- `GET /health` y `GET /health/db` son públicos y quedan fuera de `/api/v1`.
- Dentro de v1 solo se permiten cambios aditivos compatibles. Cambiar una ruta,
  método, nombre de campo, obligatoriedad, semántica, código HTTP o forma de una
  respuesta requiere una nueva versión de API y un periodo de migración.
- En v1 las colecciones se devuelven como arreglos. `GET /api/v1/vehicles`
  admite `page` y `limit` opcionales: si no se envían, conserva el listado
  completo; si se envía uno, el otro usa sus valores predeterminados (`page=1`,
  `limit=20`). `page` debe estar entre 1 y 9007199254740991 y `limit` entre 1
  y 100. La respuesta sigue siendo un arreglo y no incluye metadatos de
  paginación. Los demás listados no aceptan paginación en v1.
- Las fechas que representan instantes usan ISO 8601 con zona horaria. Las
  fechas operativas sin hora usan `YYYY-MM-DD` y no se convierten de zona.

## Autenticación y permisos

Las operaciones de negocio requieren `Authorization: Bearer <JWT>`, salvo las
operaciones que OpenAPI marque expresamente como públicas: autenticación,
recuperación de credenciales y health checks. Una identidad autenticada sin el
rol requerido recibe `403`; la ausencia o invalidez del token recibe `401`.

Los únicos roles válidos en el contrato son `ADMIN`, `OP` y `DRIVER`, coherentes
con el enum de la base de datos. `CITIZEN` no es un rol válido ni habilita rutas
públicas. La matriz de roles de OpenAPI es obligatoria para las PR que
implementen cada operación; el Frontend no puede seleccionar ni enviar el rol
que el Backend asigna a la identidad.

La definición de una operación de autenticación en OpenAPI no significa que su
handler esté implementado. El estado de disponibilidad se consulta en
`x-vintra-implementation-status`; su forma y seguridad sí quedan fijadas por
este contrato.

## Formato de errores

Todos los errores de rutas de negocio usan este envelope. `details` siempre es
un arreglo; solo contiene razones seguras y campos públicos. No se envían SQL,
stack traces, secretos ni datos personales.

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "La solicitud contiene campos no válidos.",
  "details": [
    { "field": "plate", "reason": "Debe contener seis caracteres." }
  ],
  "requestId": "8ac88c08-39a9-4cbb-88e1-7941a2b8b420"
}
```

| HTTP | Código estable | Uso |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | JSON, UUID, parámetro o regla de dominio inválidos. |
| `401` | `AUTHENTICATION_REQUIRED` | Token ausente, expirado o inválido. |
| `403` | `FORBIDDEN` | La identidad no tiene el rol requerido. |
| `404` | `NOT_FOUND` | Recurso inexistente o no visible. |
| `409` | `CONFLICT` | Duplicado o conflicto con el estado actual. |
| Otros `4xx` | `REQUEST_ERROR` | Solicitud no procesable; se conserva el estado HTTP. |
| `5xx` | `INTERNAL_ERROR` | Error inesperado; el status público es `500` y el mensaje es genérico. |

El Backend devuelve el mismo `requestId` en el cuerpo y en `X-Request-Id` para
los errores de negocio. Acepta el header entrante solo si coincide con
`^[A-Za-z0-9._-]{1,128}$`; si no, genera un UUID. CORS permite `Authorization` y
`X-Request-Id`, y expone esta última cabecera al navegador.

Los health checks conservan sus respuestas pequeñas y propias. En particular,
`/health/db` responde `500` con `{ "status": "error", "database":
"disconnected" }` si PostgreSQL no responde; no usa el envelope de negocio.

## Ejemplos contractuales

### Crear un vehículo

`POST /api/v1/vehicles` usa el catálogo `vehicle_type`, el enum SQL
`vehicle_status` y las capacidades de la migración de vehículos:

```json
{
  "vehicleTypeId": "7cebd576-18dd-4b79-9a0d-3796465e9d76",
  "vehicleStatus": "AVAILABLE",
  "plate": "ABC123",
  "capacityKg": 1250,
  "capacityYd3": 7,
  "isActive": true
}
```

La respuesta `201` incluye esos campos junto con `id`, `createdAt` y
`updatedAt`:

```json
{
  "id": "f7d4be9e-6cc7-4697-a9b4-ae295a45ae74",
  "vehicleTypeId": "7cebd576-18dd-4b79-9a0d-3796465e9d76",
  "vehicleStatus": "AVAILABLE",
  "plate": "ABC123",
  "capacityKg": 1250,
  "capacityYd3": 7,
  "isActive": true,
  "createdAt": "2026-11-29T15:00:00.000Z",
  "updatedAt": "2026-11-29T15:00:00.000Z"
}
```

Ambas capacidades son obligatorias, numéricas y mayores o iguales
a cero, conforme al DDL. `isActive` es opcional y por defecto `true`. Los
estados permitidos son `AVAILABLE`, `IN_USE`, `MAINTENANCE` y
`OUT_OF_SERVICE`. El cliente normaliza la placa y envía exactamente seis
caracteres alfanuméricos o guiones, en mayúscula y sin espacios; el Backend
valida ese formato y su unicidad. El listado devuelve un arreglo y admite
paginación opcional mediante `page` y `limit` según los límites indicados arriba.

Estos endpoints son parte del contrato v1 aunque todavía no tengan handlers;
las historias de vehículos deben implementarlos sin inventar otro payload.

### Health

`GET /health` devuelve `200` con:

```json
{ "status": "ok", "service": "vintra-backend" }
```

Validar campos requeridos, identificador duplicado, formato, tipo permitido, unidad y rango aprobado. Respuestas `201`, `400`, `401`, `403`, `409`.

### `GET /api/v1/vehicles/{vehicleId}`

Devuelve vehículo o `404`; no filtra información interna.

### `PATCH /api/v1/vehicles/{vehicleId}`

Actualiza campos expresamente permitidos. Proteger cambios de estado con reglas aprobadas. Respuestas `200`, `400`, `401`, `403`, `404`, `409`.

### `GET /api/v1/routes` y `POST /api/v1/routes`

Rutas de API candidatas. El diccionario de BD propone `macroroute` (nombre y geometría de área), `microroute` (macroruta, nombre y geometría de trayecto), `btura_neighborhood` (comuna, nombre y geometría) y relaciones de microruta con barrios/horarios. Los nombres HTTP, campos públicos, alcance GIS y operaciones CRUD se cierran con BD/producto en #54/#63/#66/#78/#79. Si se aprueba geometría, el contrato debe fijar SRID y formato; no aceptar coordenadas sin referencia espacial.

### `GET /api/v1/assignments` y `POST /api/v1/assignments`

`POST` es una operación transaccional (VIN-030, #93). Según `database/migrations/017_create_assignment.sql`, una asignación une un conductor (`driver_id`), una programación de microruta (`microroute_schedule_id`: microruta + franja horaria + día de la semana) y un vehículo (`vehicle_id`). La cuadrilla se deduce de `driver.crew_id`. Cuerpo: `{ programacionId, conductorId, vehiculoId, fecha }` con `fecha` `YYYY-MM-DD`, que debe coincidir con el día de la programación; `scheduled_start_at` y `scheduled_end_at` se calculan con la franja (`schedule.start_time`/`end_time`, hora local UTC-5). La asignación nace en estado `SCHEDULED`. Respuestas: `201`, `400` (solicitud inválida o fecha que no corresponde al día de la programación), `401`, `403` (solo `ADMIN` y `OP`), `404` y `409`.

Validaciones obligatorias una vez fijadas reglas: disponibilidad, compatibilidad, conflicto temporal, estado habilitado, referencias válidas y concurrencia. Una respuesta `409` debe identificar el conflicto con un código seguro y accionable. No permitir que dos solicitudes concurrentes creen la misma asignación incompatible; usar transacción y restricción/estrategia aprobada.

Reglas implementadas en `POST` (#93): programación, horario y microruta activos; conductor activo y vinculado; cuadrilla del conductor activa; vehículo activo y fuera de `MAINTENANCE`/`OUT_OF_SERVICE` (`IN_USE` se permite porque el cruce de horarios lo controla el chequeo temporal); y ninguna otra asignación vigente (`SCHEDULED` o `IN_PROGRESS`) que se solape en el tiempo con el mismo conductor, vehículo, cuadrilla o microruta. El `409` incluye `details: [{ field, reason }]` con el motivo. Las solicitudes simultáneas se serializan bloqueando las filas involucradas (`FOR UPDATE`) en orden fijo dentro de una transacción.

### `GET /api/v1/assignments/{assignmentId}`

Consulta asignación y estado autorizado. `404` si no existe o no puede exponerse según política de seguridad.

### Auditoría y órdenes

`GET /api/v1/assignments/{assignmentId}/history` y `GET /api/v1/work-orders/{id}` son candidatos sujetos a #84/#85 y autorización. No exponer historial a todo rol por defecto. Impresión de orden es P2 según issue #85, no parte del contrato inicial hasta priorización.
=======
`GET /health/db` devuelve `200` con:

```json
{
  "status": "ok",
  "database": "connected",
  "time": "2026-11-29T15:00:00.000Z"
}
```

Ambos endpoints son públicos y no llevan el prefijo `/api/v1`.

## Conexión desde Frontend

`VITE_API_URL` contiene solo el origen del Backend, por ejemplo
`http://localhost:3002`. Las rutas de negocio se forman como
`${VITE_API_URL}/api/v1/<ruta-openapi>`; health se consulta directamente como
`${VITE_API_URL}/health/db`. Las solicitudes protegidas envían el Bearer JWT.
El Frontend puede leer `X-Request-Id` para soporte y correlación de errores.

## Validación del contrato

OpenAPI debe pasar el lint definido en CI. La revisión de cada operación
implementada compara ruta, DTO, respuesta, códigos HTTP, seguridad y validación
con `openapi.yaml`; las pruebas de integración confirman comportamiento, no
modifican el contrato por una diferencia de implementación. Las PR futuras que
necesiten un cambio incompatible deben actualizar el contrato y versionarlo
antes de adaptar el cliente.
