# Reglas definitivas de asignación del MVP — VIN-30 (#93)

**Estado:** reglas operativas acordadas para el alcance MVP de VIN-30. OpenAPI v1
es el contrato técnico vigente y debe reflejar también la disponibilidad de los
integrantes activos. El prototipo del frontend sirve como referencia visual;
sus datos y validaciones locales no sustituyen el contrato ni las reglas del
backend.

## Fuentes del proyecto

- [HU y reglas funcionales](../modelado/README.md): HU5/HU6/HU10 y RN-02–RN-04.
- [OpenAPI v1](../openapi.yaml): payload de asignación y disponibilidad del
  conductor; el contrato de disponibilidad por integrante sigue pendiente.
- [Matriz de integración](../backend/matriz-integracion-frontend-backend.md):
  distingue horarios de microruta de turnos laborales y registra que faltan
  persistencia y disponibilidad por integrante.
- [Tareas de backend](../BACKEND_TASKS.md): B-04 requiere fuente, responsable y
  ejemplos válidos e inválidos para cada regla.

## Reglas del MVP

### 1. Ventana y conflictos

- La solicitud usa `driverId`, `microrouteScheduleId`, `vehicleId`,
  `scheduledStartAt` y `scheduledEndAt`. La cuadrilla se obtiene del conductor;
  el cliente no envía `crewId`.
- Los extremos se reciben como ISO 8601 con zona horaria y se comparan como
  instantes. El día de servicio se interpreta en `America/Bogota`.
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

- En el MVP, la selección compatible de conductor, cuadrilla, vehículo y
  microruta es responsabilidad del operador.
- No se valida compatibilidad por sector: los vehículos de 7 yd y 12 yd se
  pueden asignar a cualquier microrruta porque todavía no hay un mapa confiable
  de sectores. Tampoco se codifican restricciones por sector para volquetas
  hasta que se definan zonas concretas.
- No se valida licencia del conductor hasta acordar el requisito y modelarlo.
- El prototipo frontend tampoco tiene una matriz de requisitos; que permita
  seleccionar una combinación no significa que el sistema la haya certificado.
- No se introducen umbrales de capacidad ni licencias implícitas en este MVP.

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

La migración y los endpoints de disponibilidad deben persistir ventanas tanto
para conductores como para integrantes de cuadrilla. La PR #144 actualmente
comprueba solo al conductor, así que la disponibilidad de los integrantes sigue
pendiente de integración antes de cerrar #93.

El segundo recorrido de un vehículo de 7 yd³ pertenece a HU11/#83. Estas reglas
no lo habilitan ni definen sus condiciones de jornada.

## Casos de aceptación

| Caso | Resultado esperado |
| --- | --- |
| Conductor disponible y cada integrante activo con cobertura, cuadrilla activa, vehículo `AVAILABLE`, ruta/programación activas y sin solapamientos | Se crea la asignación. |
| Falta cobertura para el conductor o para cualquier integrante activo | `409`; se identifica la disponibilidad faltante. Si no hay integrantes activos, solo se exige cobertura del conductor. |
| Vehículo inactivo o en estado distinto de `AVAILABLE` | `409`; no se persiste la asignación. |
| Microruta, programación u horario inactivo para una asignación nueva | `409`; las asignaciones existentes no se cancelan. |
| Combinación seleccionada por el operador sin matriz de compatibilidad | Se permite si cumple estados, disponibilidad y conflictos; el sistema no declara compatibilidad automática. |
| Vehículo de 7 yd o 12 yd asignado a cualquier microrruta | Se permite; no hay validación por sector en este MVP. |
| Dos ventanas o asignaciones son adyacentes y no comparten tiempo | No se consideran solapadas. |

## Decisiones de alcance del MVP

- Se debe validar la ventana del conductor y la de cada integrante activo de su
  cuadrilla; si no hay integrantes activos, se valida solo al conductor.
- La compatibilidad por sector y la licencia quedan fuera del MVP: se permite
  asignar vehículos de 7 yd y 12 yd a cualquier microrruta y no se inventan
  requisitos de licencia.
- Antes de cerrar #93, deben estar integradas las ventanas de disponibilidad de
  todos los integrantes activos y los criterios del issue deben reflejar esta
  regla y las restricciones de vehículo diferidas.
- HU11/#83 sigue separado y no cambia las reglas de VIN-30.
