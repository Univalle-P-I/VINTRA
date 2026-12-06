# Módulo Vehículos (VIN-023 / #75)

Gestión de estado operativo, disponibilidad (`isAssignable`) e inhabilitación por falla mecánica (**HU3**, **RN-02**, **[C2]**, **RN-07**), alineado con el contrato OpenAPI y el esquema de base de datos `vehicle` y `vehicle_type`.

## Estados permitidos (`vehicle_status`)
- `AVAILABLE`: Disponible (`isAssignable = true` solo si `isActive = true`).
- `IN_USE`: En servicio (`isAssignable = false`).
- `MAINTENANCE`: En mantenimiento (`isAssignable = false`).
- `OUT_OF_SERVICE`: Fuera de servicio / Inhabilitado por falla mecánica (`isAssignable = false`).

## Transiciones permitidas
- `AVAILABLE` -> `IN_USE` | `MAINTENANCE` | `OUT_OF_SERVICE` (requiere `reason`).
- `IN_USE` -> `AVAILABLE` | `MAINTENANCE` | `OUT_OF_SERVICE` (requiere `reason`).
- `MAINTENANCE` -> `AVAILABLE` | `OUT_OF_SERVICE` (requiere `reason`).
- `OUT_OF_SERVICE` -> `MAINTENANCE` (prohibido pasar directamente a `AVAILABLE` o `IN_USE`; retorna `409 Conflict`).

Al entrar a `OUT_OF_SERVICE`, `reason` es obligatorio, se recorta y se guarda
en `vehicle.out_of_service_reason`. La razón se devuelve al consultar o listar
el vehículo como `outOfServiceReason` y se limpia al salir de ese estado. El
campo admite hasta 500 caracteres; se exigen al menos cinco después de recortar
espacios.

## Endpoints (`/api/v1`)
- `GET /api/v1/vehicle-types`: Lista tipos de vehículo activos (`isActive=true` por defecto); ADMIN y OP pueden pedir inactivos con `isActive=false`.
- `POST /api/v1/vehicle-types`: Registra un tipo de vehículo.
- `PATCH /api/v1/vehicle-types/:id`: Actualiza un tipo de vehículo.
- `GET /api/v1/vehicles/statuses`: Lista estados operativos y matriz de transiciones permitidas según OpenAPI.
- `GET /api/v1/vehicles`: Lista vehículos con `vehicleStatus`, `isAssignable` y `outOfServiceReason` cuando aplica (filtros: `status`, `vehicleTypeId`, `plate`, `isActive`, `onlyAssignable`, `page` y `limit`). Sin paginación devuelve un arreglo completo; al enviar `page` o `limit` se conserva el arreglo y se aplica el rango solicitado. DRIVER solo consulta vehículos activos.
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

### Pruebas de integración y restricciones de base de datos

Ejecuta estos comandos desde `backend`. Las pruebas PostgreSQL solo deben usar
la base aislada `vintra_test`, configurada con `.env.e2e` a partir de
`e2e.env.example`; `npm run test:e2e:prepare` aplica migraciones, seeders y
triggers a esa base.

```powershell
npm run test:migrations
npm run test:e2e -- --runInBand test/vehicles.e2e-spec.ts
$env:RUN_DB_E2E = 'true'
npm run test:e2e -- --runInBand test/asignaciones.e2e-spec.ts
```

`test:migrations` aplica, en orden, todas las migraciones a un esquema temporal
vacío dentro de `vintra_test`, verifica columnas y constraints de `vehicle` y
elimina el esquema al finalizar. Las pruebas API crean placas aleatorias
ficticias y eliminan los vehículos creados después de cada suite.

La suite de vehículos comprueba alta, consulta, duplicados, campos requeridos,
placa/capacidad inválidas, recurso inexistente, estados y disponibilidad; además
comprueba desde PostgreSQL las violaciones `uq_vehicle_plate`,
`fk_vehicle_vehicle_type`, `ck_vehicle_capacity_kg`,
`ck_vehicle_capacity_yd3` y `NOT NULL`. La suite de asignaciones verifica que
`MAINTENANCE`, `IN_USE`, `OUT_OF_SERVICE` y un vehículo inactivo no se puedan
asignar. Los errores HTTP mantienen el formato común del filtro API
(`statusCode`, `code`, `details` y `requestId`). Los resultados ejecutados y los
datos ficticios se registran en [`../../test/vehicle-test-evidence.md`](../../test/vehicle-test-evidence.md).
