# Usuarios

## Estado del módulo

El contrato de usuarios está aprobado en
[OpenAPI](../../openapi.yaml), pero sigue **pendiente de runtime**: `UsersController`
no contiene handlers y los métodos de `UserService` están incompletos. No se
deben presentar estas rutas como disponibles.

| Método | Ruta | Propósito | Acceso | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/users` | Listar y filtrar cuentas. | ADMIN | Pendiente |
| POST | `/api/v1/users` | Crear una cuenta y su perfil inicial. | ADMIN | Pendiente |
| GET | `/api/v1/users/{userId}` | Consultar una cuenta y su perfil. | ADMIN | Pendiente |
| PATCH | `/api/v1/users/{userId}` | Actualizar datos o estado de una cuenta. | ADMIN | Pendiente |
| POST | `/api/v1/users/{userId}/profiles` | Asignar un rol a una cuenta. | ADMIN | Pendiente |

## Campos y validaciones contractuales

`GET /users` admite los filtros opcionales `q` (nombre o documento),
`userRole` (`ADMIN`, `OP` o `DRIVER`) e `isActive`. Las colecciones se devuelven
como arreglos y no tienen paginación en v1.

`POST /users` requiere:

- `documentType`: actualmente solo `CC`.
- `documentId`: de 1 a 20 caracteres.
- `firstName` y `lastName`: de 1 a 80 caracteres cada uno.
- `email`: correo válido, máximo 254 caracteres.
- `userRole`: `ADMIN`, `OP` o `DRIVER`.
- `userStatus`: `ACTIVE` o `INACTIVE`.
- `phone` es opcional; `isActive` es opcional y por defecto `true`.

El body no acepta contraseña ni hash. El backend debe gestionar las credenciales
mediante el flujo de restablecimiento. `userStatus` e `isActive` son campos
distintos y no se deben intercambiar.

`PATCH /users/{userId}` solo admite los campos modificables definidos en el
esquema `UpdateUser`. El perfil se asigna de forma independiente mediante
`POST /users/{userId}/profiles`, cuyo body contiene únicamente `userRole`.
Los detalles de request, response y errores (`400`, `401`, `403`, `404`, `409`
y `500`, según operación) están en [OpenAPI](../../openapi.yaml).

## Alineación con el DER v2

La tabla de cuenta es `user_account`; contiene los datos de identificación,
contacto, estado y credenciales. Los roles se almacenan por separado en
`profile`, con `user_account_id` y `user_role`. El DER v2 no define una tabla
`user_data` ni un campo `user_data_id`; esos nombres no deben aparecer como
parte del modelo vigente. `pwd_hash` nunca se expone en respuestas.

La referencia de columnas y restricciones es el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md). Las rutas
del contrato no se consideran implementadas hasta que sus handlers coincidan
con OpenAPI y el modelo aprobado.
