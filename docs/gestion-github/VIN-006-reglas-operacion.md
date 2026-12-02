# VIN-006 — Reglas de operación que afectan al dominio

**Estado:** análisis de fuentes funcionales; las condiciones operativas que no
estén especificadas requieren validación antes de codificarse.

Este documento separa la evidencia técnica disponible de las decisiones de
operación. Los ejemplos ilustran los criterios suministrados; no autorizan
condiciones adicionales. Un validador de API comprueba lo implementado; la
aprobación operativa corresponde a Producto/Operaciones.

## Lectura de las fuentes funcionales

- La HU11 suministrada está ubicada en Sprint 2 y pide registrar un segundo
  recorrido para vehículos de 7 yd³ cuando haga falta completar la ruta. Sus
  tareas y checklist requieren validar capacidad, asociar y conservar ambos
  recorridos, y evitar conflictos.
- El documento suministrado para delimitar el MVP incluye disponibilidad,
  planificación, asignación de vehículo/conductor/cuadrilla, validaciones,
  orden de trabajo y trazabilidad en el flujo administrativo. Sus exclusiones
  expresas se centran en móvil, GPS de campo y participación ciudadana; no
  excluye el segundo recorrido.
- El issue #53 está cerrado con sus criterios de confirmación de alcance y
  exclusiones marcados completos. Junto con HU11, esto respalda considerar la
  capacidad de segundo recorrido como parte del alcance previsto del MVP.
- El issue [#83](https://github.com/Univalle-P-I/VINTRA/issues/83) sigue abierto,
  sin comentarios de decisión; pide confirmar fuente, capacidad, cuándo se
  permite, jornada y conflictos. Por tanto, HU11 respalda el **alcance de la
  capacidad**, pero no prueba que la regla operativa completa esté aprobada.
- El contrato [OpenAPI v1](../openapi.yaml) es la fuente técnica normativa.
  Asigna estados de vehículo, define ventanas de disponibilidad del conductor
  y exige que asignaciones detecten conflictos transaccionalmente. Sin embargo,
  esas operaciones de disponibilidad y asignación están marcadas `pending`.
- Los issues [#75](https://github.com/Univalle-P-I/VINTRA/issues/75),
  [#76](https://github.com/Univalle-P-I/VINTRA/issues/76),
  [#79](https://github.com/Univalle-P-I/VINTRA/issues/79),
  [#93](https://github.com/Univalle-P-I/VINTRA/issues/93) y
  [#83](https://github.com/Univalle-P-I/VINTRA/issues/83) son los validadores
  de implementación/decisión asociados. #83 y #93 siguen abiertos. #75 está
  cerrado con sus criterios de aceptación marcados como completos; #76 está
  cerrado, pero OpenAPI sigue marcando la disponibilidad como pendiente y el
  contrato solo cubre ventanas de conductor, no de cada integrante.
  #79 está cerrado y cubre existencia/relación padre, pero no decide el efecto
  de desactivar una ruta al asignar.

**Conclusión:** HU11 permanece dentro del alcance previsto del MVP. La regla
operativa mínima que propone es permitir a Operaciones registrar un segundo
recorrido de un vehículo de 7 yd³ cuando lo necesite para completar la ruta,
conservando ambos recorridos y evitando conflictos. El issue #83 confirma que
esta regla todavía requiere decisión funcional adjunta antes de considerarla
aprobada para implementación. Las fuentes no definen duración de jornada,
tiempo de traslado, máximo de viajes por jornada ni excepciones; no se deben
inventar esos límites.

## Matriz de reglas y evidencia

| Regla | Fuente disponible | Responsable/validador | Ejemplo válido para validar | Ejemplo inválido para validar | Pendiente de decisión funcional |
| --- | --- | --- | --- | --- | --- |
| Estado de vehículo | HU3, #75 cerrado con los criterios de aceptación completos, enum `vehicle_status` de `007_create_vehicle.sql` y matriz publicada en OpenAPI y `backend/src/vehiculos/README.md`. | La matriz del módulo `estado-vehiculo.rules.ts` define las transiciones; `isVehicleAssignable` bloquea estados distintos de `AVAILABLE` y vehículos inactivos. Las pruebas unitarias verifican transiciones permitidas y rechazadas. La decisión de VIN-023 queda registrada en #75 y su contrato técnico en OpenAPI. | Vehículo activo en `AVAILABLE` se ofrece como asignable. | Vehículo `OUT_OF_SERVICE` o `MAINTENANCE` se rechaza para una asignación nueva; `OUT_OF_SERVICE` solo puede volver a `MAINTENANCE`. | VIN-023 no tiene decisión funcional pendiente en el repositorio. El efecto de inactivar una ruta y el impacto sobre asignaciones ya existentes no forman parte de esta matriz y deben tratarse en sus respectivos tickets. |
| Estado y disponibilidad del personal | HU5/HU6, #76, migraciones `014`–`016` y schema `Availability` de OpenAPI. | El contrato define ventanas ISO con inicio inclusivo/fin exclusivo sin solapamiento para conductor, pero endpoint y persistencia siguen `pending`. No existe en v1 una disponibilidad por recolector/cuadrilla. C3/Personal y C4/QA son responsables de validar #76/B-16. | Conductor con ventana `isAvailable=true` que cubre el intervalo completo de la asignación. | Conductor con `isAvailable=false` o sin ventana que cubra la asignación. | Resolver la discrepancia de #76: la HU habla de todo el personal y cuadrillas; v1 solo modela conductor. No afirmar que se valida disponibilidad individual de recolectores hasta ampliar contrato/datos o ajustar HU5/HU6. |
| Estado de ruta y programación | HU7–HU9, #79 y schemas `Microroute`/`Schedule` con `isActive` en OpenAPI. | C2/Rutas valida existencia, relación padre e integridad de barrios conforme a #79; C1/Asignaciones valida que el `microrouteScheduleId` exista. No hay regla contractual que diga si `isActive=false` bloquea asignación. | Microruta existente con programación semanal existente. | Microruta inexistente o sin padre válido. | Producto/Operaciones y C2 deben decidir si una microruta/programación inactiva bloquea nuevas asignaciones y el efecto sobre las existentes. #79 no lo resuelve. |
| Conflictos de horario | HU10, OpenAPI (POST `/assignments`, estado `pending`), #93 y tabla `assignment`. | C1/Asignaciones aplica validación transaccional y `409`; C4/QA prueba los casos en #93. OpenAPI/dashboard especifica intervalos que se solapan para mismo vehículo o cuadrilla derivada; HU10/#93 incluyen también conductor. | Dos asignaciones del mismo recurso en horarios adyacentes, si se ratifica rango `[inicio, fin)`, no se cruzan. | Dos asignaciones activas del mismo vehículo, conductor o cuadrilla derivada con intervalo solapado: rechazar. | #93 debe formalizar estados que ocupan recurso, intervalo adyacente y escrituras concurrentes. No tratar la columna `crewId` como entrada: OpenAPI deriva cuadrilla del conductor. |
| Compatibilidad conductor–vehículo | HU10 y #93 exigen compatibilidad; `Driver`/`Vehicle` y OpenAPI no registran licencia profesional ni matriz de vehículos permitidos. | C1/Asignaciones carece de dato verificable para automatizar. Producto/Operaciones aprueba criterio; C3/Personal identifica fuente; C4/QA lo prueba en #93. | Una combinación que una fuente aprobada declara compatible. | Una combinación que esa fuente declara incompatible; sin la fuente, no hay resultado automático verificable. | **Bloqueo de datos:** decidir si se incorpora una habilitación al modelo/contrato o se cambia HU10 a revisión manual. #93 no debe inferir compatibilidad por capacidad ni por pertenencia a cuadrilla. |
| Estructura y composición de cuadrilla | HU5/HU6, #76, schema `SetCrewMembers` y contrato `CreateAssignment`. | En v1 la UI no envía cuadrilla en `CreateAssignment`: se deriva de la cuadrilla actual del conductor. C3/Personal valida asociación de integrantes; C1/Asignaciones deriva la cuadrilla y detecta sus conflictos; C4/QA prueba #76/#93. | Asignar un conductor vinculado a una cuadrilla registrada; respuesta deriva esa misma cuadrilla. | Enviar `crewId` adicional al contrato v1, o elegir un conductor sin cuadrilla válida si #93 confirma que se exige cuadrilla. | HU10 suministrada pide seleccionar la cuadrilla por separado, en conflicto con OpenAPI. Actualizar HU10/Frontend para derivarla del conductor. No fijar mínimo/máximo de recolectores ni roles sin decisión de Operaciones. |
| Segundo recorrido de 7 yd³ | HU11 y #83; el seeder `007_insert_vehicle_type.sql` incluye `7YD`. #53 confirma alcance general, pero #83 sigue abierto y exige adjuntar decisión/fuente para la regla. | C1/Asignaciones valida capacidad y conflictos; C4/QA prueba permitido/rechazado en #83 (abierto). Producto/Operaciones debe aprobar el criterio funcional. | Vehículo `7YD` registra segundo recorrido necesario para completar la ruta, asociado y conservado; sin solapamientos. | Vehículo de otra capacidad intenta usar HU11, o el segundo recorrido se cruza con una asignación activa. | #83 solicita la decisión que falta: fuente de capacidad, criterio “cuando sea necesario”, relación con jornada y conflictos. HU11 prueba que se contempla en alcance, no sustituye la aprobación operativa del ticket #83. |

## Ajuste de HU10/HU11/HU12

- **HU10:** el contrato fija los identificadores y ventanas. #93 es el validador
  técnico de disponibilidad/conflictos/compatibilidad. Antes de cerrar #58,
  registrar definiciones y casos en #93; resolver la falta de fuente de
  habilitaciones de conductor antes de prometer compatibilidad automática.
- **HU11:** las historias suministradas la sitúan en el Sprint 2 y solicitan
  expresamente el segundo recorrido de 7 yd³; el documento de alcance no la
  excluye y #53 cerró la confirmación de alcance/exclusiones. Mantener esta
  capacidad dentro del alcance previsto, pero la aprobación operativa sigue
  pendiente en #83. Representar cada recorrido como una asignación con su
  propio intervalo; el contrato v1 no incluye `tripNumber`.
- **HU12:** la auditoría registra cuándo cambió la asignación, qué cambió, el
  estado anterior/nuevo cuando aplique y quién hizo el cambio. No sustituye la
  validación de HU10 ni añade datos de dominio que HU12 no solicite.

## Aprobaciones y decisiones pendientes

Completar antes de cerrar #58:

| Decisión | Responsable | Resultado | Fecha |
| --- | --- | --- | --- |
| Catálogo/transiciones de vehículo | C2/Flota; #75 | #75 cerrado con criterios completos; matriz publicada en OpenAPI y en la documentación del módulo. | Aceptada en VIN-023 |
| Efecto de inactivar ruta al asignar | C2/Rutas; #79 | No definido por VIN-023 ni por la matriz de estados de vehículo. | Pendiente |
| Disponibilidad de recolectores y cuadrilla, además del conductor | C3/Personal + Producto; resolver contrato #66 y evidencia de #76 | OpenAPI solo define ventanas de conductor; endpoint y persistencia están `pending` | Pendiente |
| Conflicto por vehículo/conductor/cuadrilla, ventanas y estado de asignación | C1/Asignaciones + C4/QA; registrar en #93 | OpenAPI define conflicto transaccional; #93 está abierto y HU10 incluye conductor | Pendiente formalizar casos y evidencia en #93 |
| Fuente de habilitación conductor–vehículo y automatización o revisión manual | Producto/Operaciones + C3/Personal; registrar en #93 y HU10 | No hay dato de habilitación en el esquema descrito; no automatizar sin fuente | Pendiente |
| Contradicción de selección de cuadrilla y mínimo/roles de composición | C1/Asignaciones + C3/Personal; ajustar HU10 y, si hace falta, HU5/HU6 | OpenAPI deriva cuadrilla del conductor y no define mínimos/roles | Pendiente de alinear HU10; mínimos solo si Operaciones los requiere |
| Regla operativa del segundo recorrido (cuándo, jornada y conflicto) | Producto/Operaciones + C1/Asignaciones + C4/QA; decisión y fuente en #83 | HU11 acredita alcance; #83 sigue abierto sin decisión/fuente adjunta | Pendiente |

Tras las decisiones pendientes, actualizar este documento y los criterios
oficiales de HU10/HU11/HU12. Adjuntar en #58 las decisiones enlazadas a los
issues #76, #79, #83 y #93, identificar validador funcional y técnico para cada fila, y
marcar los criterios solo con evidencia verificable. Los casos de API se
implementan y prueban en los issues técnicos enlazados; #58 no sustituye su CI.
