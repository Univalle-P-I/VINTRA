# Turnos y horarios de microruta

## Estado

El módulo `horarios` implementa las operaciones contractuales de lectura,
creación, actualización y baja lógica de horarios. El contrato está descrito en
[OpenAPI](../../openapi.yaml).

En v1, `schedule` representa el horario operativo de una microruta, no un turno
laboral del personal. La disponibilidad de conductores e integrantes de
cuadrilla es un contrato separado documentado en
[API_PERSONAL.md](API_PERSONAL.md).

## Endpoints contractuales

| Método | Ruta | Propósito | Roles | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/schedules` | Listar horarios con filtros. | ADMIN, OP | Implementado |
| POST | `/api/v1/schedules` | Crear horario y asociaciones por día. | ADMIN, OP | Implementado |
| PATCH | `/api/v1/schedules/{id}` | Actualizar datos, días o microruta. | ADMIN, OP | Implementado |
| DELETE | `/api/v1/schedules/{id}` | Desactivar sin borrar asociaciones históricas. | ADMIN, OP | Implementado |

No existe una ruta contractual para consultar un horario por ID ni una colección
pública `/microroute-schedules`. La creación y actualización gestionan el
horario y sus asociaciones con microrutas/días dentro de una transacción.

## Campos y reglas

`GET /schedules` admite `isActive`, `microrouteId` UUID, `dayOfWeek` entre 1 y 7
y `q` para buscar el nombre del horario o de la microruta. No admite paginación.

`POST /schedules` requiere:

- `name`: texto de hasta 20 caracteres.
- `microrouteId`: UUID de una microruta existente.
- `startTime` y `endTime`: hora en formato `HH:mm` o `HH:mm:ss`; el fin debe
  ser posterior al inicio.
- `daysOfWeek`: arreglo no vacío, sin duplicados, con días ISO del 1 (lunes)
  al 7 (domingo).

`PATCH` permite actualizar los campos definidos por `UpdateSchedule`; al cambiar
los días o la microruta conserva los IDs de asociaciones históricas. `DELETE`
es una baja lógica y conserva las asociaciones referenciadas por asignaciones.

Los esquemas, respuestas y códigos HTTP están en
[OpenAPI](../../openapi.yaml). Los errores de negocio siguen el envelope de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md).
