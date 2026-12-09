# Módulo Seguimiento

Este módulo agrupa la lectura de datos geográficos para el mapa y la entidad
que almacenará posiciones vinculadas a asignaciones.

## Estado

`GET /api/v1/map-data` está implementado en
`MapDataController` y `MapDataService`. Devuelve GeoJSON de
macrorrutas, microrrutas y barrios activos, además de posiciones ya persistidas.
Admite filtros `assignmentId`, `from`, `to` y
`limit`; por defecto consulta hasta 500 posiciones.

El registro de nuevas posiciones y la consulta de historial por asignación
siguen pendientes en las rutas contractuales
`/assignments/{assignmentId}/positions`. `SeguimientoController`
y `SeguimientoService` son actualmente estructura base para ese trabajo;
no exponen endpoints de captura ni historial.

El resumen `/api/v1/dashboard/summary` pertenece al módulo Dashboard,
no a Seguimiento. El alcance actual no incluye GPS en vivo, ETA ni proveedores
cartográficos externos.

## Estructura

`MapDataController` y `MapDataService` implementan
`GET /map-data`. `SeguimientoController` y
`SeguimientoService` permanecen como base para las operaciones de
posición por asignación. La entidad `VehiclePosition` mapea la tabla
`vehicle_position`.

## Persistencia

La tabla `vehicle_position` guarda `assignment_id`,
`geom` (`geometry(Point, 4326)`), `is_active`,
`recorded_at` y `created_at`. La migración
`018_create_vehicle_position.sql` añade la clave foránea a
`assignment` e índices por asignación/fecha y espaciales. Las
migraciones son la fuente del esquema; `synchronize` permanece
desactivado.

## Límites

- `GET /map-data` solo consulta posiciones ya guardadas; no transmite
  ni genera coordenadas.
- El registro y el historial por asignación siguen pendientes, aunque el
  contrato y la tabla estén definidos.
- GPS en vivo, ETA y servicios externos requieren alcance y decisión aparte.
