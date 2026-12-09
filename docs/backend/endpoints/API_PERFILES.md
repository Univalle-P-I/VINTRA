# Perfiles

## Estado del módulo

Las operaciones contractuales de perfiles están implementadas por
`UsersController` y `UserService` bajo `/users`.
`ProfileController` no expone rutas; no debe confundirse con los
handlers activos.

| Método | Ruta | Propósito | Acceso | Runtime |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/users/{userId}/profiles` | Asignar o reactivar un rol en una cuenta. | ADMIN | Implementado |
| DELETE | `/api/v1/users/{userId}/profiles/{userRole}` | Desactivar un rol de una cuenta. | ADMIN | Implementado |

No existe un endpoint independiente `/api/v1/profiles` ni operaciones
contractuales para listar o consultar perfiles por separado. La consulta de
cuenta devuelve sus perfiles mediante `GET /users/{userId}`.

El parámetro `userId` debe ser UUID. El body de POST requiere solo el campo
`userRole`, con uno de estos valores: ADMIN, OP o DRIVER. No se aceptan
propiedades adicionales. El contrato define
los códigos de error y schemas en [OpenAPI](../../openapi.yaml); el formato de
error común está en [API_SPECIFICATION.md](../../API_SPECIFICATION.md).

`profile.user_account_id` referencia `user_account.id`. Una
cuenta puede tener varios perfiles, pero la combinación
`(user_account_id, user_role)` es única. `is_active`
determina si un perfil está habilitado. Consulta el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
