# Reglas de implementación de asignación — VIN-30 (#93)

**Estado:** criterios técnicos implementados para VIN-30. La revisión manual de
compatibilidad describe el comportamiento actual del sistema; su aceptación por
Producto/Operaciones debe quedar registrada en el issue #93 antes de cerrar ese
criterio. OpenAPI v1 es el contrato técnico vigente. El prototipo del frontend
sirve como referencia visual; sus datos y validaciones locales no sustituyen el
contrato ni las reglas del backend.

## Fuentes del proyecto

- [HU y reglas funcionales](../modelado/README.md): HU5/HU6/HU10 y RN-02–RN-04.
- [OpenAPI v1](../openapi.yaml): payload de asignación y disponibilidad del
  conductor y de integrantes de cuadrilla.
- [Matriz de integración](../backend/matriz-integracion-frontend-backend.md):
  distingue horarios de microruta de turnos laborales y registra las rutas de
  disponibilidad implementadas para cada persona.
- [Tareas de backend](../BACKEND_TASKS.md): B-04 requiere fuente, responsable y
  ejemplos válidos e inválidos para cada regla.

## Reglas del MVP

### 1. Ventana y conflictos

- La solicitud usa `driverId`, `microrouteScheduleId`, `vehicleId`,
  `scheduledStartAt` y `scheduledEndAt`. La cuadrilla se obtiene del conductor;
  el cliente no envía `crewId`.
- Los extremos se reciben como ISO 8601 con zona horaria y se comparan como
  instantes. El día de servicio se interpreta en `America/Bogota`.
- Una asignación nueva siempre inicia en `SCHEDULED`; si se envía
  `assignmentStatus`, solo se acepta ese valor.
- La ventana es semiabierta `[inicio, fin)`: `fin` debe ser posterior a `inicio`;
  dos asignaciones adyacentes no se solapan.
- La ventana debe quedar dentro del día y del horario de la programación de la
  microruta seleccionada.
- Se rechaza con `409` si el conductor, su cuadrilla derivada, el vehículo o la
  microruta tienen otra asignación vigente (`SCHEDULED` o `IN_PROGRESS`) que se
  cruce con la ventana.

### 2. Estado de los recursos y de la ruta

- El conductor debe estar activo y vinculado a una cuadrilla activa.
- El vehículo debe estar activo y en estado `AVAILABLE`. `IN_USE`,
  `MAINTENANCE`, `OUT_OF_SERVICE` y los vehículos inactivos no se ofrecen ni se
  aceptan para una asignación nueva.
- Para una asignación nueva, la microruta, la programación y su horario deben
  estar activos. La desactivación no cancela ni modifica asignaciones existentes.
- Una asignación completada o cancelada libera sus recursos para una nueva
  ventana que no se cruce con otra asignación vigente.

### 3. Disponibilidad por turno

- El conductor y cada integrante activo de su cuadrilla deben tener, cada uno,
  una ventana `isAvailable=true` que cubra por completo `[inicio, fin)`.
- Si falta cobertura para cualquiera de esas personas, la creación responde
  `409`. Si la cuadrilla no tiene integrantes activos, se valida únicamente al
  conductor.
- Las ventanas se almacenan como instantes ISO 8601 con zona horaria, usan fin
  exclusivo y no pueden solaparse para la misma persona.
- La cuadrilla derivada debe estar activa y libre de otra asignación que se
  cruce. La disponibilidad de cada integrante se administra por separado de la
  programación de la ruta.
- `schedule` y `microroute_schedule` describen horarios de ruta; no sustituyen
  los turnos laborales del personal.

### 4. Compatibilidad de recursos

- La implementación actual deja la selección de conductor, cuadrilla, vehículo
  y microruta al operador. La API no certifica que la combinación sea compatible;
  Producto/Operaciones debe confirmar este criterio en #93.
- El runtime no valida tipo ni sector: permite asignar vehículos de 7 yd y
  12 yd a cualquier microrruta si pasan las demás reglas. No hay un mapa
  confiable de sectores ni una restricción aprobada para volquetas; Producto/
  Operaciones debe ratificar en #93 si acepta este límite.
- No se valida licencia del conductor hasta acordar el requisito y modelarlo.
- El prototipo frontend tampoco tiene una matriz de requisitos; que permita
  seleccionar una combinación no significa que el sistema la haya certificado.
- No se introducen umbrales de capacidad ni licencias implícitas. Si #93 no
  confirma la selección manual, se requiere una fuente verificable antes de
  automatizar esta regla.

## Alineación del frontend y del backend

El panel actual de operaciones conserva asignaciones en memoria y permite
seleccionar cuadrilla, microruta, vehículo e intervalo. Para integrarlo con la
API v1 debe seleccionar al conductor, mostrar su cuadrilla derivada y enviar
`microrouteScheduleId`. El backend sigue siendo la autoridad para persistencia,
disponibilidad y conflictos; la validación local solo mejora la respuesta de la
interfaz.

La interfaz debe ofrecer únicamente microrrutas activas y vehículos activos en
estado `AVAILABLE`. El backend debe rechazar microrrutas, programaciones y
horarios inactivos para asignaciones nuevas. Una transición de estado no cancela
automáticamente asignaciones existentes.

La disponibilidad se persiste por separado para conductores e integrantes de
cuadrilla. La API de asignaciones valida las ventanas de todas las personas
activas de la cuadrilla, y solo exige la del conductor cuando no hay miembros
activos.

El segundo recorrido de un vehículo de 7 yd³ pertenece a HU11/#83, que está
diferida y fuera del MVP actual por falta de aprobación operativa. Estas reglas
aplican conflictos genéricos entre ventanas, pero no habilitan segundos
recorridos, no limitan su cantidad por jornada y no definen sus condiciones.

## Casos de aceptación

| Caso | Resultado esperado |
| --- | --- |
| Conductor disponible y cada integrante activo con cobertura, cuadrilla activa, vehículo `AVAILABLE`, ruta/programación activas y sin solapamientos | Se crea la asignación. |
| Falta cobertura para el conductor o para cualquier integrante activo | `409`; se identifica la disponibilidad faltante. Si no hay integrantes activos, solo se exige cobertura del conductor. |
| Vehículo inactivo o en estado distinto de `AVAILABLE` | `409`; no se persiste la asignación. |
| Microruta, programación u horario inactivo para una asignación nueva | `409`; las asignaciones existentes no se cancelan. |
| Combinación seleccionada por el operador sin matriz de compatibilidad | El runtime la acepta si cumple las demás validaciones; esto no certifica compatibilidad y debe ratificarse en #93. |
| Vehículo de 7 yd o 12 yd asignado a cualquier microrruta | El runtime lo permite si cumple las demás reglas; #93 debe registrar si esta limitación se aprueba. |
| Dos ventanas o asignaciones son adyacentes y no comparten tiempo | No se consideran solapadas. |

## Decisiones de alcance del MVP

- Se debe validar la ventana del conductor y la de cada integrante activo de su
  cuadrilla; si no hay integrantes activos, se valida solo al conductor.
- El runtime no valida sector, tipo de vehículo ni licencia. Producto/Operaciones
  debe confirmar en #93 si estas limitaciones se aceptan; no se inventan
  requisitos de compatibilidad.
- Antes de cerrar #93, los criterios del issue deben reflejar la disponibilidad
  de los integrantes activos, la selección manual de compatibilidad si se
  aprueba y las restricciones de vehículo que siguen diferidas.
- HU11/#83 sigue separado y no cambia las reglas de VIN-30.
