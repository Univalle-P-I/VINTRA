# Rutas: macrorutas, microrutas y barrios

## Estado

Los handlers de rutas de `develop` implementan las diez operaciones de la tabla
siguiente. La antigua referencia a la PR #141 «abierta/no integrada» está
obsoleta: esa implementación ya está integrada. Los roles, payloads y esquemas
normativos se consultan en [OpenAPI](../../openapi.yaml).

| Método | Ruta | Propósito | Roles contractuales |
| --- | --- | --- | --- |
| GET | `/api/v1/macrorutas` | Listar macrorutas (`isActive` opcional). | ADMIN, OP |
| POST | `/api/v1/macrorutas` | Crear una macroruta. | ADMIN |
| GET | `/api/v1/macrorutas/{id}` | Consultar macroruta por UUID. | ADMIN, OP |
| GET | `/api/v1/microrutas` | Listar microrutas; filtrar por `macrorouteId` y `isActive`. | ADMIN, OP |
| POST | `/api/v1/microrutas` | Crear microruta asociada a macroruta. | ADMIN |
| GET | `/api/v1/microrutas/{id}` | Consultar microruta con sus barrios ordenados. | ADMIN, OP |
| GET | `/api/v1/microrutas/{id}/barrios` | Listar barrios asociados, en orden de visita. | ADMIN, OP |
| PUT | `/api/v1/microrutas/{id}/barrios` | Reemplazar las asociaciones y su orden. | ADMIN |
| GET | `/api/v1/barrios` | Listar barrios (`isActive` opcional). | ADMIN, OP |
| GET | `/api/v1/barrios/{id}` | Consultar barrio por UUID. | ADMIN, OP |

No hay endpoints implementados para crear o actualizar barrios, actualizar o
eliminar macrorutas/microrutas, ni eliminar asociaciones. No se documentan como
rutas disponibles.

## Contratos de escritura y validaciones

- Crear macroruta: `code`, `name` y `geom` son requeridos. `geom` es GeoJSON
  `MultiLineString` en SRID 4326.
- Crear microruta: requiere `macrorouteId`, `code`, `name` y `geom` de tipo
  `MultiLineString`; la macroruta referenciada debe existir.
- Reemplazar barrios: requiere `items`; cada elemento contiene `neighborhoodId`
  UUID y `orderVisit` entero mayor o igual a 1. La asociación evita barrios u
  órdenes duplicados por microruta, según el contrato y sus restricciones.
- Los identificadores de ruta son UUID. Los listados no tienen paginación en
  v1.
- Los barrios usan geometría `MultiPolygon` en SRID 4326; las microrutas y
  macrorutas usan `MultiLineString` en SRID 4326.

Los esquemas GeoJSON completos, campos de respuesta y códigos HTTP están en
[OpenAPI](../../openapi.yaml). Los errores de negocio usan el envelope de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md); se contemplan, según
operación, errores `400`, `401`, `403`, `404`, `409` y `500`.

## Acceso efectivo

La matriz de OpenAPI es el requisito normativo. Antes de declarar conformidad
de runtime, verificar los guards y roles del controlador para cada operación;
la documentación no sustituye esa comprobación. La fuente del modelo espacial
y sus claves es el [diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
