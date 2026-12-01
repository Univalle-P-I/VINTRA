# Seguimiento

## Estado

La estructura inicial del módulo de seguimiento ya está integrada, pero
`SeguimientoController` no declara endpoints ni lógica GPS. Las operaciones
relacionadas con posiciones y mapas están contratadas en
[OpenAPI](../../openapi.yaml) y siguen **pendientes de runtime**. La PR #148 ya
no está abierta; su andamiaje no equivale a una API funcional.

## Operaciones contractuales relacionadas

| Método | Ruta | Propósito | Roles | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/assignments/{assignmentId}/positions` | Consultar historial de posiciones. | ADMIN, OP, DRIVER | Pendiente |
| POST | `/api/v1/assignments/{assignmentId}/positions` | Registrar posición en una asignación. | ADMIN, OP, DRIVER | Pendiente |
| GET | `/api/v1/map-data` | Obtener datos geográficos para el mapa operativo. | ADMIN, OP | Pendiente |
| GET | `/api/v1/dashboard/summary` | Obtener el resumen operativo del dashboard. | ADMIN, OP | Pendiente |

Las dos primeras operaciones pertenecen a la ruta de asignaciones porque cada
posición debe estar asociada a una asignación. No hay un endpoint contractual
`/vehicle-positions` ni una ruta `/vehicle-positions/me`.

`GET /api/v1/map-data` admite `assignmentId`, `from` y `to` opcionales;
`GET /api/v1/dashboard/summary` admite `date` opcional en `America/Bogota`.
Ambas siguen pendientes y se documentan aquí solo como operaciones
relacionadas con las vistas de seguimiento, no como handlers del módulo actual.

## Datos y reglas

La tabla `vehicle_position` vincula cada posición con `assignment`. La solicitud
de registro contiene `lat`, `lng` y `recordedAt`; la latitud debe estar entre
-90 y 90, la longitud entre -180 y 180 y la fecha debe incluir zona horaria.
El backend debe verificar la autorización de la asignación antes de aceptar o
devolver posiciones.

El esquema persistente usa un punto geográfico y almacena el instante reportado
por el dispositivo por separado del instante de creación del servidor. Véase
el [diccionario de datos](../../base-de-datos/diccionario-de-datos.md).

Las respuestas, filtros y códigos HTTP aprobados se encuentran en
[OpenAPI](../../openapi.yaml); el formato común de error está en
[API_SPECIFICATION.md](../../API_SPECIFICATION.md). Mientras no existan
handlers, no debe afirmarse que se guardan, consultan o transmiten posiciones
GPS en runtime.
