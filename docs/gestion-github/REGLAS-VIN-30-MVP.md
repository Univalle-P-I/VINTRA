# Reglas definitivas de asignación del MVP — VIN-30 (#93)

**Estado:** definición vigente para el alcance MVP de VIN-30. El contrato
normativo es OpenAPI v1. El prototipo actual del frontend sirve como referencia
del flujo visual, pero sus datos locales y validaciones no sustituyen el
contrato ni las reglas del backend.

## Fuentes del proyecto

- [HU y reglas funcionales](../modelado/README.md): HU5/HU6/HU10 y RN-02–RN-04.
- [OpenAPI v1](../openapi.yaml): payload de asignación y esquema de ventanas de
  disponibilidad para conductor.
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

- El conductor seleccionado debe tener una ventana de disponibilidad
  `isAvailable=true` que cubra por completo `[inicio, fin)`.
- La ausencia de una ventana, una ventana `isAvailable=false` o una cobertura
  parcial significa que la persona no está disponible y la creación responde
  `409`.
- Las ventanas se almacenan como instantes ISO 8601 con zona horaria, usan fin
  exclusivo y no pueden solaparse para la misma persona.
- La cuadrilla derivada debe estar activa y libre de otra asignación que se
  cruce. En este MVP no se consulta una ventana de turno independiente por cada
  integrante de la cuadrilla; el contrato v1 de asignaciones solo identifica al
  conductor y el contrato `Availability` solo representa sus ventanas.
- `schedule` y `microroute_schedule` describen horarios de ruta; no sustituyen
  los turnos laborales del personal.

### 4. Compatibilidad de recursos

- En el MVP, la selección compatible de conductor, cuadrilla, vehículo y
  microruta es responsabilidad del operador.
- El backend valida estado y conflictos, incluida la ventana del conductor
  contra las ventanas `Availability` persistidas por los endpoints
  contractuales. No calcula compatibilidad automática por tipo/capacidad del
  vehículo ni por licencia o cualificación: el modelo de microruta no registra
  requisitos y el modelo de conductor no registra esas credenciales.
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

La migración 039 y los endpoints contractuales
`GET/PUT /api/v1/drivers/{driverId}/availability` persisten las ventanas que usa
la validación de asignaciones. La compatibilidad automática no forma parte de
este MVP; requeriría una decisión de alcance y datos de requisitos por
microruta y cualificaciones de conductores.

El segundo recorrido de un vehículo de 7 yd³ pertenece a HU11/#83. Estas reglas
no lo habilitan ni definen sus condiciones de jornada.

## Casos de aceptación

| Caso | Resultado esperado |
| --- | --- |
| Conductor activo y disponible, cuadrilla activa, vehículo `AVAILABLE`, ruta/programación activas y sin solapamientos | Se crea la asignación. |
| Ventana del conductor ausente, no disponible o con cobertura parcial | `409`; se identifica el conductor y el motivo. |
| Vehículo inactivo o en estado distinto de `AVAILABLE` | `409`; no se persiste la asignación. |
| Microruta, programación u horario inactivo para una asignación nueva | `409`; las asignaciones existentes no se cancelan. |
| Combinación seleccionada por el operador sin matriz de compatibilidad | Se permite si cumple estados, disponibilidad y conflictos; el sistema no declara compatibilidad automática. |
| Dos ventanas o asignaciones son adyacentes y no comparten tiempo | No se consideran solapadas. |

## Decisiones de alcance del MVP

- Se valida disponibilidad por ventana del conductor; no se requieren ventanas
  separadas de cada integrante de cuadrilla en la API v1 de asignaciones.
- La compatibilidad es selección manual del operador; la API no afirma validarla
  automáticamente.
- La migración `039_create_driver_availability.sql` y los endpoints contractuales
  `GET/PUT /api/v1/drivers/{driverId}/availability` persisten las ventanas que
  valida la API de asignaciones.
- Antes de cerrar #93, sus criterios deben reflejar la disponibilidad por ventana
  del conductor y la selección manual de compatibilidad definida aquí.
- HU11/#83 sigue separado y no cambia las reglas de VIN-30.
