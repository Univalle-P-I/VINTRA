# Perfiles

## Estado del módulo

El contrato v1 incluye la asignación de un perfil mediante
`POST /api/v1/users/{userId}/profiles`. La operación está **pendiente de
runtime**: `ProfileController` no declara handlers y los métodos de
`ProfileService` están incompletos.

No hay endpoints contractuales independientes bajo `/api/v1/profiles`, ni están
contratados endpoints para consultar, activar o desactivar perfiles.

## Endpoint contractual

| Método | Ruta | Propósito | Acceso | Respuesta de éxito |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/users/{userId}/profiles` | Asignar un rol a una cuenta existente. | ADMIN | `201 Created`, perfil creado |

`userId` debe ser UUID. El body requiere solamente `userRole`, con uno de los
valores `ADMIN`, `OP` o `DRIVER`; no se aceptan propiedades adicionales. El
contrato contempla `400` para datos inválidos, `401` sin autenticación,
`403` por rol insuficiente, `404` si la cuenta no existe y `409` si el rol ya
está asignado.

La forma completa del recurso y sus respuestas están en el esquema `Profile`
de [OpenAPI](../../openapi.yaml). Los errores de negocio usan el envelope de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md).

## Relación con el DER v2

`profile.user_account_id` referencia `user_account.id`. Una cuenta puede tener
varios perfiles, pero la combinación `(user_account_id, user_role)` es única.
`is_active` determina si ese perfil está habilitado. No se debe inferir la
existencia de rutas de lectura o actualización a partir de estas columnas.
Consúltese el [diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
