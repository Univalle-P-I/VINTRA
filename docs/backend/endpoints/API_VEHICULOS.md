# Vehículos

## Contrato y estado en runtime

El contrato v1 está aprobado en [API_SPECIFICATION.md](../../API_SPECIFICATION.md)
y [OpenAPI](../../openapi.yaml). Las operaciones listadas tienen handler; la
marca «Implementado» confirma disponibilidad en runtime, no la conformidad
completa de cada respuesta.

### Operaciones del contrato OpenAPI

| Método | Ruta | Propósito | Estado del handler |
| --- | --- | --- | --- |
| GET | `/api/v1/vehicle-types` | Listar tipos. | Implementado |
| POST | `/api/v1/vehicle-types` | Crear tipo de vehículo. | Implementado |
| PATCH | `/api/v1/vehicle-types/{id}` | Actualizar tipo de vehículo. | Implementado |
| GET | `/api/v1/vehicles` | Filtrar y listar vehículos. | Implementado |
| POST | `/api/v1/vehicles` | Crear un vehículo. | Implementado |
| GET | `/api/v1/vehicles/{vehicleId}` | Consultar por UUID. | Implementado |
| PATCH | `/api/v1/vehicles/{vehicleId}` | Actualizar campos mutables. | Implementado |
| GET | `/api/v1/vehicles/statuses` | Listar estados y transiciones. | Implementado |
| PATCH | `/api/v1/vehicles/{vehicleId}/status` | Cambiar estado operativo. | Implementado |

### Rutas de estado operativo (VIN-023 / #75)

| Método | Ruta | Propósito |
| --- | --- | --- |
| GET | `/api/v1/vehicles/statuses` | Consultar estados, asignabilidad y transiciones permitidas. |
| PATCH | `/api/v1/vehicles/{vehicleId}/status` | Cambiar el estado con validación de transición. |

Las rutas del catálogo y del cambio de estado están incluidas en OpenAPI v1. Los tres métodos contractuales de tipos (`GET/POST /vehicle-types` y `PATCH /vehicle-types/{id}`) están implementados para ADMIN/OP y devuelven el schema `VehicleType`. El catálogo admite `isActive`.

## Detalle de rutas de tipos y estado operativo

- `POST /vehicle-types` requiere `code` (1–30 caracteres, recortado y convertido
  a mayúsculas) y `name` (1–100 caracteres, recortado). `isActive` es opcional
  y por defecto `true`. El código es único; un duplicado produce `409`.
- `PATCH /vehicle-types/{id}` acepta parcialmente `code`, `name` e `isActive`
  con las mismas validaciones. `id` debe ser UUID; un tipo inexistente produce
  `404` y un código duplicado `409`.
- `GET /vehicles/statuses` no recibe parámetros y devuelve `code`, `label`,
  `allowsAssignment` y `allowedNextStatuses`.
- `PATCH /vehicles/{vehicleId}/status` requiere `vehicleStatus` y acepta
  `reason` opcional de hasta 500 caracteres. `vehicleId` debe ser UUID. La transición debe
  estar permitida; las transiciones inválidas o un estado sin cambio producen
  `409`. Para pasar a `OUT_OF_SERVICE`, `reason` debe tener al menos cinco
  caracteres después de recortar espacios, de lo contrario se produce `400`.
  La respuesta utiliza el schema `Vehicle`, con `isAssignable` y
  `outOfServiceReason`.

## Listado y paginación

`GET /api/v1/vehicles` admite `status` (alias compatible de `vehicleStatus`),
`vehicleStatus`, `vehicleTypeId`, `plate`, `isActive`, `onlyAssignable`,
`page` y `limit`.

- `plate` admite hasta seis caracteres; se recorta y se normaliza a mayúsculas,
  y se busca por coincidencia parcial.
- Sin `isActive`, se listan vehículos activos. `onlyAssignable=true` limita a
  vehículos activos disponibles.
- Los conductores no pueden solicitar ni consultar vehículos inactivos,
  incluido el detalle por ID.
- Si se envía `page` o `limit`, se activa paginación: `page` es entero de 1 a
  `9007199254740991`, `limit` entero de 1 a 100. Si falta uno, toma el valor
  predeterminado 1 o 20, respectivamente.
- La respuesta es un arreglo sin metadatos de paginación.

## Alineación del contrato

`GET /vehicle-types` acepta `isActive` y devuelve los campos
de `VehicleType`. Los roles del catálogo y de sus operaciones de
creación/actualización son ADMIN y OP, conforme a OpenAPI. Para los demás
campos, permisos, validaciones y respuestas, prevalecen los schemas de
[OpenAPI](../../openapi.yaml).

## Validaciones, errores y auditoría

`POST /vehicles` requiere `vehicleTypeId`, `vehicleStatus`, `plate`,
`capacityKg` y `capacityYd3`; las dos capacidades se reciben como números
finitos no negativos y `isActive` es opcional. `reason` es opcional y debe
tener entre cinco y 500 caracteres al registrar un vehículo `OUT_OF_SERVICE`.
La placa se recorta, pasa a mayúsculas y debe tener seis caracteres; una placa
duplicada produce `409`. El tipo referenciado debe existir y estar activo.

`PATCH /vehicles/{vehicleId}` admite parcialmente `vehicleTypeId`, `vehicleStatus`,
`plate`, `capacityKg`, `capacityYd3`, `isActive` y `reason`; valida los campos
con las mismas reglas y comprueba las transiciones de estado. Un ID o tipo
inexistente produce `404`.

Las escrituras configuran `app.current_user_id` y `app.request_ip` mediante
`set_config` dentro de la transacción; no dependen de un
`ContextoAuditoriaService`.

Para los códigos y el formato de error público, prevalece
[API_SPECIFICATION.md](../../API_SPECIFICATION.md). El esquema físico y las
restricciones se describen en el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
