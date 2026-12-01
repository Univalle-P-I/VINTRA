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
| GET | `/api/v1/vehicles` | Filtrar y listar vehículos. | Implementado |
| POST | `/api/v1/vehicles` | Crear un vehículo. | Implementado; contrato no alineado |
| GET | `/api/v1/vehicle-types` | Listar tipos. | Implementado; filtros/permisos difieren |
| GET | `/api/v1/vehicles/{vehicleId}` | Consultar por UUID. | Implementado; permisos/respuesta difieren |
| PATCH | `/api/v1/vehicles/{vehicleId}` | Actualizar campos mutables. | Implementado; permisos/contrato por verificar |

### Rutas actuales adicionales no contratadas en OpenAPI

| Método | Ruta runtime | Propósito |
| --- | --- | --- |
| POST | `/api/v1/vehicle-types` | Crear un tipo de vehículo. |
| PATCH | `/api/v1/vehicle-types/{id}` | Actualizar un tipo de vehículo. |
| GET | `/api/v1/vehicles/statuses` | Consultar el catálogo de estados. |
| PATCH | `/api/v1/vehicles/{id}/status` | Cambiar el estado de un vehículo. |

Estas cuatro rutas existen en el controlador, pero no son parte del contrato
normativo publicado. No deben presentarse como rutas aprobadas hasta que se
actualice OpenAPI conforme al proceso de versionado.

## Datos de las rutas adicionales actuales

- `POST /vehicle-types` requiere `code` (1–30 caracteres, recortado y convertido
  a mayúsculas) y `name` (1–100 caracteres, recortado). `isActive` es opcional
  y por defecto `true`. El código es único; un duplicado produce `409`.
- `PATCH /vehicle-types/{id}` acepta parcialmente `code`, `name` e `isActive`
  con las mismas validaciones. `id` debe ser UUID; un tipo inexistente produce
  `404` y un código duplicado `409`.
- `GET /vehicles/statuses` no recibe parámetros y devuelve el catálogo runtime
  con valores internos, etiqueta, posibilidad de asignación y transiciones
  permitidas.
- `PATCH /vehicles/{id}/status` requiere `vehicleStatus` y acepta `reason`
  opcional de hasta 500 caracteres. `id` debe ser UUID. La transición debe
  estar permitida; las transiciones inválidas o un estado sin cambio producen
  `409`. Para pasar a `out_of_service`, `reason` debe tener al menos cinco
  caracteres, de lo contrario se produce `400`.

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
  `AVAILABLE`, `IN_USE`, `MAINTENANCE` y `OUT_OF_SERVICE`. El DTO actual recibe
  las capacidades como cadenas numéricas y expone valores internos como
  `available`, `in_service`, `maintenance` y `out_of_service`.
- El contrato limita `POST /vehicles` a ADMIN; el controlador permite ADMIN y
  OP. Para `GET /vehicle-types` el contrato limita ADMIN/OP, mientras el
  controlador también permite DRIVER. El detalle de vehículo tiene una
  diferencia similar de autorización.
- El contrato de `GET /vehicle-types` contempla `isActive`; el handler actual
  no recibe ese query parameter.
- El DTO actual normaliza la placa a mayúsculas y verifica seis caracteres,
  pero no valida el patrón contractual de letras, números y guiones.
- El formato de respuesta real de las entidades debe compararse con los
  esquemas `Vehicle` y `VehicleType` antes de declarar los handlers conformes.

No se deben corregir estas diferencias cambiando silenciosamente el contrato:
la implementación debe ajustarse a OpenAPI o tramitarse una actualización
compatible aprobada.

## Validaciones, errores y auditoría

`POST /vehicles` requiere `vehicleTypeId`, `vehicleStatus`, `plate`,
`capacityKg` y `capacityYd3`; las dos capacidades se reciben como cadenas
numéricas no negativas y `isActive` es opcional. `reason` es opcional y debe
tener al menos cinco caracteres al registrar un vehículo `out_of_service`.
La placa se recorta, pasa a mayúsculas y debe tener seis caracteres; una placa
duplicada produce `409`. El tipo referenciado debe existir y estar activo.

`PATCH /vehicles/{id}` admite parcialmente `vehicleTypeId`, `vehicleStatus`,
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
