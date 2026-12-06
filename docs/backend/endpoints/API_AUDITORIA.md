# Auditoría

## Estado actual

No existe un endpoint REST público de auditoría en `docs/openapi.yaml` ni un
módulo/controlador de auditoría registrado en el backend de `develop`. Por lo
tanto, no se debe consumir ni documentar `/api/v1/audit-logs/:resource` como una
ruta disponible.

El esquema de base de datos sí define tablas de auditoría y sus relaciones;
consúltese el [diccionario de datos](../../base-de-datos/diccionario-de-datos.md).
La existencia de esas tablas no implica que haya una API HTTP para consultarlas.

El contrato v1 sí contempla `GET /api/v1/assignments/{assignmentId}/history`
para el historial específico de una asignación. Esta operación es parte del
módulo de asignaciones y sigue pendiente de implementación; no equivale a una
API genérica de auditoría.

## Contrato y seguridad

No hay ruta, método, payload, rol ni respuesta aprobados para una consulta
genérica de auditoría. Una futura API requiere una decisión de alcance y una
actualización de [OpenAPI](../../openapi.yaml); sus recursos y permisos no se
deben inferir de las tablas `*_log`.

El contrato común vigente está en
[API_SPECIFICATION.md](../../API_SPECIFICATION.md). El issue #66 está cerrado;
las definiciones contractuales no están pendientes por ese issue.
