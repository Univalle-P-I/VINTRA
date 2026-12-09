# Seguimiento

## Estado

`GET /api/v1/map-data` está implementado en `MapDataController`; devuelve
geometrías activas de rutas y barrios, además de posiciones ya persistidas. No
registra posiciones nuevas ni ofrece un historial filtrado por asignación. La
consulta y el registro de posiciones en `/assignments/{assignmentId}/positions`
siguen pendientes de runtime.

`GET /api/v1/dashboard/summary` también está implementado, pero pertenece al
módulo Dashboard, no al módulo Seguimiento. El alcance no incluye GPS en vivo,
ETA ni integración con proveedores externos.

## Operaciones contractuales

| Método | Ruta | Propósito | Roles | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/assignments/{assignmentId}/positions` | Consultar historial de posiciones de una asignación. | ADMIN, OP, DRIVER | Pendiente |
| POST | `/api/v1/assignments/{assignmentId}/positions` | Registrar posición en una asignación. | ADMIN, OP, DRIVER | Pendiente |
| GET | `/api/v1/map-data` | Obtener geometrías operativas y posiciones persistidas para el mapa. | ADMIN, OP | Implementado |
| GET | `/api/v1/dashboard/summary` | Obtener el resumen operativo del dashboard. | ADMIN, OP | Implementado (módulo Dashboard) |

Las dos primeras operaciones pertenecen a Asignaciones porque cada posición
está asociada a una asignación. La autorización de DRIVER debe comprobar la
propiedad de la asignación, no confiar en un UUID del cliente. No hay una ruta
contractual `/vehicle-positions` ni `/vehicle-positions/me`.

`GET /api/v1/map-data` admite `assignmentId`, `from`, `to` y `limit` opcionales;
el límite por defecto es 500. `GET /api/v1/dashboard/summary` admite `date`
opcional, interpretada en `America/Bogota`.

## Datos y reglas

La tabla `vehicle_position` vincula cada posición con `assignment`. El contrato
pendiente de registro contiene `lat`, `lng` y `recordedAt`; la latitud debe estar
entre -90 y 90, la longitud entre -180 y 180 y la fecha debe incluir zona
horaria. El backend debe verificar la autorización de la asignación antes de
aceptar o devolver posiciones por esos endpoints.

El esquema persistente usa un punto geográfico y almacena el instante reportado
por el dispositivo separado del instante de creación del servidor. Véase el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).

Las respuestas, filtros y códigos HTTP están en
[OpenAPI](../../openapi.yaml); el formato común de error está en
[API_SPECIFICATION.md](../../API_SPECIFICATION.md). Que `map-data` devuelva
posiciones existentes no implica captura de GPS en tiempo real.
