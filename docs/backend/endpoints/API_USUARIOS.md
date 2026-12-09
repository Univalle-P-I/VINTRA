# Usuarios

## Estado del módulo

`UsersController` y `UserService` implementan las operaciones contractuales de
consulta, creación, actualización y gestión de roles descritas en
[OpenAPI](../../openapi.yaml). La marca `implemented` confirma que existe un
handler; la conformidad completa se valida por operación con las pruebas del
backend.

| Método | Ruta | Propósito | Acceso | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/users` | Listar y filtrar cuentas. | ADMIN | Implementado |
| POST | `/api/v1/users` | Crear una cuenta y su perfil inicial. | ADMIN | Implementado |
| GET | `/api/v1/users/{userId}` | Consultar una cuenta y sus perfiles. | ADMIN | Implementado |
| PATCH | `/api/v1/users/{userId}` | Actualizar datos o estado de una cuenta. | ADMIN | Implementado |
| POST | `/api/v1/users/{userId}/profiles` | Asignar o reactivar un rol. | ADMIN | Implementado |
| DELETE | `/api/v1/users/{userId}/profiles/{userRole}` | Desactivar un rol. | ADMIN | Implementado |

## Campos y validaciones contractuales

`GET /users` admite los filtros opcionales `q` (nombre o documento), `userRole`
(`ADMIN`, `OP` o `DRIVER`) e `isActive`. Las colecciones se devuelven como
arreglos y no tienen paginación en v1.

`POST /users` requiere:

- `documentType`: actualmente solo `CC`.
- `documentId`: de 1 a 20 caracteres.
- `firstName` y `lastName`: de 1 a 80 caracteres cada uno.
- `email`: correo válido, máximo 254 caracteres.
- `userRole`: `ADMIN`, `OP` o `DRIVER`.
- `userStatus`: `ACTIVE` o `INACTIVE`.
- `phone` es opcional; `isActive` es opcional y por defecto `true`.

El body no acepta contraseña ni hash. La cuenta inicia una credencial mediante
el flujo de restablecimiento. `userStatus` e `isActive` son campos distintos.
Las respuestas incluyen los roles activos y mantienen `userRole` como campo de
compatibilidad.

`PATCH /users/{userId}` solo admite los campos modificables definidos en
`UpdateUser`. `POST /users/{userId}/profiles` asigna/reactiva un rol y
`DELETE /users/{userId}/profiles/{userRole}` lo desactiva. No se puede dejar la
cuenta sin roles, quitar el propio rol ADMIN, eliminar al último administrador
activo ni quitar DRIVER mientras la cuenta tenga un conductor activo.

Los detalles de requests, responses y errores (`400`, `401`, `403`, `404`, `409`
y `500`, según operación) están en [OpenAPI](../../openapi.yaml).

## Alineación con el DER v2

La tabla de cuenta es `user_account`; contiene los datos de identificación,
contacto, estado y credenciales. Los roles se almacenan por separado en
`profile`, con `user_account_id` y `user_role`. El DER v2 no define una tabla
`user_data` ni un campo `user_data_id`; esos nombres no deben aparecer como
parte del modelo vigente. `pwd_hash` nunca se expone en respuestas.

La referencia de columnas y restricciones es el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
