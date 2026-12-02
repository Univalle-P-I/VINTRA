# Vehículos

## Contrato y estado en runtime

El contrato v1 está aprobado en [API_SPECIFICATION.md](../../API_SPECIFICATION.md)
y [OpenAPI](../../openapi.yaml). El listado y varios handlers están integrados,
pero existen diferencias de forma, permisos y rutas entre el contrato y el
controlador actual. «Implementado» significa que hay un handler; no certifica
conformidad con el contrato.

### Operaciones del contrato OpenAPI

| Método | Ruta | Propósito | Estado del handler |
| --- | --- | --- | --- |
| GET | `/api/v1/vehicles` | Filtrar y listar vehículos. | Implementado; respuesta y estados alineados |
| POST | `/api/v1/vehicles` | Crear un vehículo. | Implementado; contrato alineado |
| GET | `/api/v1/vehicle-types` | Listar tipos. | Implementado; query `isActive` y schema de respuesta pendientes |
| GET | `/api/v1/vehicles/{vehicleId}` | Consultar por UUID. | Implementado; schema de respuesta alineado |
| PATCH | `/api/v1/vehicles/{vehicleId}` | Actualizar campos mutables. | Implementado; respuesta alineada |

### Rutas de estado operativo (VIN-023 / #75)

| Método | Ruta | Propósito |
| --- | --- | --- |
| GET | `/api/v1/vehicles/statuses` | Consultar estados, asignabilidad y transiciones permitidas. |
| PATCH | `/api/v1/vehicles/{vehicleId}/status` | Cambiar el estado con validación de transición. |

Las dos rutas están incluidas en el contrato OpenAPI v1. El catálogo y la
respuesta del cambio de estado exponen los códigos públicos del enum SQL; no
exponen los nombres internos de la entidad TypeORM.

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

## Diferencias de contrato que deben conservarse visibles

- OpenAPI define capacidades como números no negativos y estados contractuales
  `AVAILABLE`, `IN_USE`, `MAINTENANCE` y `OUT_OF_SERVICE`. Las respuestas de
  vehículo exponen `vehicleStatus`, `isAssignable` y `outOfServiceReason`;
  no exponen propiedades internas de TypeORM.
- El contrato limita `POST /vehicles` a ADMIN; el controlador aplica ese rol.
  Para `GET /vehicle-types` el contrato limita ADMIN/OP; el controlador ya
  aplica esos roles, pero aún no recibe el query `isActive`.
- El contrato de `GET /vehicle-types` contempla `isActive`; el handler actual
  no recibe ese query parameter.
- Los endpoints de tipos de vehículo y las diferencias de permisos descritas
  arriba siguen pendientes de alineación con sus schemas y roles OpenAPI; no
  son parte del cambio VIN-023.

No se deben corregir estas diferencias cambiando silenciosamente el contrato:
la implementación debe ajustarse a OpenAPI o tramitarse una actualización
compatible aprobada.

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
