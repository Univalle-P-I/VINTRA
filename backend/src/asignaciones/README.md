# Asignaciones (VIN-30 / #93)

El módulo implementa las operaciones de [OpenAPI v1](../../../docs/openapi.yaml)
con prefijo `/api/v1`: creación, consulta, actualización e historial. El servicio
usa las entidades compartidas `Assignment`, `Schedule`,
`MicrorouteSchedule` y `StaffAvailability`.

## Creación y auditoría

- Una asignación nueva siempre se guarda como `SCHEDULED`. El contrato y el DTO
  solo aceptan ese estado cuando el cliente envía `assignmentStatus`.
- La creación valida disponibilidad del conductor y de cada integrante activo
  de la cuadrilla derivada, estados de recursos, horario de microruta y cruces
  temporales dentro de una transacción.
- Antes de escribir, el servicio configura `app.current_user_id` y
  `app.request_ip` en la transacción; los triggers usan ese contexto para el
  historial de auditoría.
- La API no calcula compatibilidad conductor–vehículo: hoy la combinación la
  selecciona el operador y este límite requiere ratificación en #93. No se
  presenta esa selección como compatibilidad certificada.

El detalle de rutas, roles, payloads, validaciones y errores está en
[OpenAPI](../../../docs/openapi.yaml) y en
[API_ASIGNACIONES.md](../../../docs/backend/endpoints/API_ASIGNACIONES.md).
