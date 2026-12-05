# Turnos y horarios de microruta

## Estado

No hay un módulo `turnos` ni handlers de horarios en `develop`. El contrato de
horarios está aprobado en [OpenAPI](../../openapi.yaml), pero las operaciones
están **pendientes de runtime**. El contrato común ya fue aprobado bajo el
issue #66; no debe seguir describiéndose como una decisión pendiente.

En v1, `schedule` representa el horario operativo de una microruta, no un turno
laboral del personal. La disponibilidad de conductores e integrantes de
cuadrilla es un contrato separado documentado en
[API_PERSONAL.md](API_PERSONAL.md).

## Endpoints contractuales

| Método | Ruta | Propósito | Roles | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/schedules` | Listar horarios con filtros. | ADMIN, OP | Pendiente |
| POST | `/api/v1/schedules` | Crear horario y asociaciones por día. | ADMIN, OP | Pendiente |

No están contratadas rutas de lectura por ID, actualización o eliminación, ni
una colección pública `/microroute-schedules`. La operación de creación gestiona
en una transacción el horario y sus asociaciones con microrutas/días.

## Campos y reglas

`GET /schedules` admite `microrouteId` UUID, `dayOfWeek` entre 1 y 7 y `q` para
buscar el nombre del horario o de la microruta. No admite paginación.

`POST /schedules` requiere:

- `name`: texto de hasta 20 caracteres.
- `microrouteId`: UUID de una microruta existente.
- `startTime` y `endTime`: hora en formato `HH:mm` o `HH:mm:ss`; el fin debe
  ser posterior al inicio.
- `daysOfWeek`: arreglo no vacío, sin duplicados, con días ISO del 1 (lunes)
  al 7 (domingo).

La respuesta contractual agrupa los días del horario en `daysOfWeek`. El
modelo persistente relaciona `schedule` con `microroute_schedule`; véase el
[diccionario de datos](../../base-de-datos/diccionario-de-datos.md).

Los esquemas, respuestas y códigos `400`, `401`, `403`, `409` y `500` están en
[OpenAPI](../../openapi.yaml). Los errores de negocio siguen el envelope de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md).
