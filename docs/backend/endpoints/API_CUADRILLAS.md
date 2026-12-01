# Cuadrillas

## Estado y autorización

El CRUD de cuadrillas está integrado en `develop`. El guard JWT global protege
el controlador, pero `CuadrillasController` no aplica `@Roles()`. Los roles
indicados abajo son los exigidos por el contrato aprobado, no restricciones
locales que hoy haga cumplir este controlador.

La definición normativa está en
[API_SPECIFICATION.md](../../API_SPECIFICATION.md) y
[OpenAPI](../../openapi.yaml). El issue #66 está cerrado.

## Endpoints implementados

| Método | Ruta | Propósito | Rol contractual | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/cuadrillas` | Listar cuadrillas. | ADMIN, OP | JWT global; sin filtro de rol local |
| POST | `/api/v1/cuadrillas` | Crear una cuadrilla. | ADMIN | JWT global; sin filtro de rol local |
| GET | `/api/v1/cuadrillas/{id}` | Consultar una cuadrilla. | ADMIN, OP | JWT global; sin filtro de rol local |
| PATCH | `/api/v1/cuadrillas/{id}` | Actualizar nombre o actividad. | ADMIN | JWT global; sin filtro de rol local |
| DELETE | `/api/v1/cuadrillas/{id}` | Desactivar lógicamente. | ADMIN | JWT global; sin filtro de rol local |

`{id}` debe ser UUID. `GET` admite `isActive`; por defecto devuelve activas.
El listado no está paginado y se ordena por `createdAt` e `id` ascendentes.

## Cuerpos y reglas

- `POST` requiere `name`, cadena recortada de 1 a 100 caracteres.
- `PATCH` admite `name` (1–100 caracteres) e `isActive`; los campos omitidos
  conservan su valor.
- `DELETE` establece `isActive: false` y devuelve el registro actualizado.
  La reactivación se realiza con `PATCH` y `{ "isActive": true }`.
- Se rechazan propiedades que no pertenecen al DTO.

La entidad `crew` contiene nombre y estado de actividad. La asignación de
integrantes es un recurso distinto y sus operaciones actuales están bajo
`/api/v1/personal/crew-members`; véase
[API_PERSONAL.md](API_PERSONAL.md).

## Operaciones todavía pendientes

`PUT /api/v1/cuadrillas/{id}/members` aparece en OpenAPI como reemplazo de
membresía y requiere ADMIN, pero no existe en el controlador actual. Su body
contractual es `memberAccountIds` (UUID únicos, al menos uno); no debe
confundirse con el CRUD existente de integrantes.

Los códigos HTTP, esquemas y envelope común de errores están en
[OpenAPI](../../openapi.yaml) y
[API_SPECIFICATION.md](../../API_SPECIFICATION.md).
