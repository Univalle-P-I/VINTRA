# Módulo Vehículos (VIN-023 / #75)

Gestión de estado operativo, disponibilidad (`esAsignable`) e inhabilitación por falla mecánica (**HU3**, **RN-02**, **[C2]**, **RN-07**), alineado con el esquema de base de datos `vehicle` y `vehicle_type`.

## Estados permitidos (`vehicle_status`)
- `available` (`AVAILABLE`): Disponible (`esAsignable = true` si `activo = true`).
- `in_service` (`IN_USE`): En servicio (`esAsignable = false`).
- `maintenance` (`MAINTENANCE`): En mantenimiento (`esAsignable = false`).
- `out_of_service` (`OUT_OF_SERVICE`): Fuera de servicio / Inhabilitado por falla mecánica (`esAsignable = false`).

## Transiciones permitidas
- `available` -> `in_service` | `maintenance` | `out_of_service` (requiere `reason`).
- `in_service` -> `available` | `maintenance` | `out_of_service` (requiere `reason`).
- `maintenance` -> `available` | `out_of_service` (requiere `reason`).
- `out_of_service` -> `maintenance` (prohibido pasar directo a `available` o `in_service` sin mantenimiento previo; retorna `409 Conflict`).

## Endpoints (`/api/v1`)
- `GET /api/v1/vehicle-types`: Lista tipos de vehículo activos (`isActive=true` por defecto); ADMIN y OP pueden pedir inactivos con `isActive=false`.
- `POST /api/v1/vehicle-types`: Registra un tipo de vehículo.
- `PATCH /api/v1/vehicle-types/:id`: Actualiza un tipo de vehículo.
- `GET /api/v1/vehicles/statuses`: Lista estados operativos y matriz de transiciones permitidas.
- `GET /api/v1/vehicles`: Lista vehículos con `isAssignable` (filtros: `status` como alias de `vehicleStatus`, `vehicleTypeId`, `plate`, `isActive`, `onlyAssignable`, `page` y `limit`). Sin paginación devuelve un arreglo completo; al enviar `page` o `limit` se conserva el arreglo y se aplica el rango solicitado. DRIVER solo consulta vehículos activos.
- `GET /api/v1/vehicles/:id`: Consulta un vehículo por UUID con su disponibilidad actual.
- `POST /api/v1/vehicles`: Registra un vehículo en la flota.
- `PATCH /api/v1/vehicles/:id/status`: Ejecuta transición de estado operativo e inhabilitación por falla mecánica (`ActualizarEstadoVehiculoDto`).
- `PATCH /api/v1/vehicles/:id`: Actualiza atributos del vehículo (validando máquina de estados si cambia `vehicleStatus`).

Las respuestas de vehículo usan los nombres del contrato API (`vehicleTypeId`,
`vehicleStatus`, `capacityKg`, `capacityYd3`, `isActive`, `isAssignable` y
`outOfServiceReason`). Para registrar un vehículo `OUT_OF_SERVICE` o cambiarlo
a ese estado, el `reason` debe tener al menos cinco caracteres y se conserva en
`out_of_service_reason`.

### Listado y paginación (VIN-020 / #72)

`GET /api/v1/vehicles` admite los filtros `status` (alias de
`vehicleStatus`), `vehicleTypeId`, `plate`, `isActive` y `onlyAssignable`.
`onlyAssignable=true` limita el resultado a vehículos activos en estado
`AVAILABLE`. La búsqueda por placa es parcial y no distingue mayúsculas.

Sin `page` ni `limit`, devuelve todos los registros coincidentes. Si se envía
cualquiera de los dos, aplica paginación por desplazamiento: `page` empieza en
1 y admite valores enteros hasta `9007199254740991`; `limit` va de 1 a 100.
Los valores predeterminados son `page=1` y `limit=20`. La respuesta sigue
siendo un arreglo, sin metadatos de paginación.
Parámetros inválidos responden `400`. Un usuario con rol `DRIVER` solo ve
vehículos activos; pedir `isActive=false` o consultar un vehículo inactivo
responde `403`.
