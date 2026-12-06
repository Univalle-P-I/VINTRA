# VIN-006 — Reglas de operación que afectan al dominio

**Respecto a HU11/#83:** queda diferida y fuera del MVP actual porque no hay una
decisión ni fuente operativa aprobada. Reabrir la regla solo cuando
Producto/Operaciones registre esa evidencia. Las reglas de HU10 ya
implementadas se registran como tales; HU11 es la única fila diferida de esta
matriz.

Este documento separa la evidencia técnica disponible de las decisiones de
operación. Los ejemplos ilustran los criterios suministrados; no autorizan
condiciones adicionales. Un validador de API comprueba lo implementado; la
aprobación operativa corresponde a Producto/Operaciones.

## Lectura de las fuentes funcionales

- La HU11 suministrada pide un segundo recorrido de 7 yd³ cuando haga falta
  completar la ruta. Describe la necesidad, pero no define la fuente de
  capacidad, las condiciones operativas ni una aprobación de Producto.
- El documento suministrado para delimitar el MVP incluye disponibilidad,
  planificación, asignación de vehículo/conductor/cuadrilla, validaciones,
  orden de trabajo y trazabilidad en el flujo administrativo. Sus exclusiones
  expresas se centran en móvil, GPS de campo y participación ciudadana; no
  excluye el segundo recorrido.
- El issue #53 confirma el alcance general del MVP, pero no aprueba las
  condiciones operativas de HU11.
- El issue [#83](https://github.com/Univalle-P-I/VINTRA/issues/83) sigue abierto
  y no tiene comentarios ni fuente de decisión (verificado el 6 de diciembre de
  2026). Sus criterios indican diferir HU11 y cerrar el ticket como no incluido
  si la regla no está aprobada. El issue #58 está cerrado, pero su ficha no
  registra cuál opción se eligió para la regla de 7 yd³ ni enlaza una aprobación;
  su cierre no reemplaza esa evidencia.
- El contrato [OpenAPI v1](../openapi.yaml) es la fuente técnica normativa.
  Define ventanas de disponibilidad por conductor e integrante de cuadrilla y
  exige que asignaciones detecten conflictos transaccionalmente. Las ventanas
  se persisten y la creación de asignaciones valida a todos los miembros activos
  de la cuadrilla derivada.
- Los issues [#75](https://github.com/Univalle-P-I/VINTRA/issues/75),
  [#76](https://github.com/Univalle-P-I/VINTRA/issues/76),
  [#79](https://github.com/Univalle-P-I/VINTRA/issues/79),
  [#93](https://github.com/Univalle-P-I/VINTRA/issues/93) y
  [#83](https://github.com/Univalle-P-I/VINTRA/issues/83) son los validadores
  de implementación/decisión asociados. #83 sigue abierto; #93 cerró el 4 de
  diciembre de 2026. #75 y #76 también están cerrados; el contrato v1 y el
  runtime cubren ventanas individuales de conductores e integrantes de
  cuadrilla. #79 cerró la jerarquía y las relaciones de rutas. La API de #93
  implementa además los estados activos requeridos al crear asignaciones.

**Decisión para VIN-032:** no incluir el segundo recorrido en el MVP actual y
dejar HU11 diferida. No se encontró aprobación ni fuente operativa adjunta
para resolver los puntos del issue #83: capacidad, cuándo se permite, jornada
y conflictos. Esto aplica el criterio de aceptación del ticket; no afirma que
la operación sea inválida en general. Las fuentes tampoco definen duración de
jornada, tiempo de traslado, máximo de viajes por jornada ni excepciones, por
lo que no se deben inventar esos límites.

**Comportamiento existente:** el catálogo incluye el tipo `7YD` y la API
genérica de asignaciones permite asociar vehículos a ventanas propias. El
backend ya rechaza ventanas solapadas para el mismo vehículo entre asignaciones
vigentes y permite ventanas consecutivas. No identifica un viaje como “segundo”,
no restringe esa operación a `7YD` y no limita viajes por jornada. Ese control
genérico de conflictos no constituye implementación ni aprobación de HU11.

## Matriz de reglas y evidencia

| Regla | Fuente disponible | Responsable/validador | Ejemplo válido para validar | Ejemplo inválido para validar | Estado/decisión funcional |
| --- | --- | --- | --- | --- | --- |
| Estado de vehículo | HU3, #75 cerrado con sus criterios completos, enum `vehicle_status` y matriz publicada en OpenAPI y `backend/src/vehiculos/README.md`. | `isVehicleAssignable` bloquea estados distintos de `AVAILABLE` y vehículos inactivos; pruebas unitarias verifican las transiciones. | Vehículo activo en `AVAILABLE` se acepta en una asignación nueva. | Vehículo `OUT_OF_SERVICE`, `MAINTENANCE` o inactivo se rechaza; `OUT_OF_SERVICE` solo puede volver a `MAINTENANCE`. | Implementado en VIN-023/#75 y aplicado por VIN-30/#93. Un cambio de estado no cancela ni modifica asignaciones existentes. |
| Estado y disponibilidad del personal | HU5/HU6, #76, migraciones `014`–`016`, `038`–`039` y schemas de disponibilidad de OpenAPI. | `GET/PUT` persiste ventanas de conductores e integrantes. Crear asignación exige cobertura disponible para el conductor y cada integrante activo de su cuadrilla derivada; las ventanas individuales no se solapan y se actualizan transaccionalmente. | Conductor y todos los integrantes activos con ventanas `isAvailable=true` que cubren la asignación. | El conductor o cualquier integrante activo carece de cobertura disponible para el intervalo. | Implementado en VIN-024/#76 y aplicado por VIN-30/#93. No se impone cantidad mínima de integrantes; si el conductor no tiene cuadrilla, se valida su propia disponibilidad. |
| Estado de ruta y programación | HU7–HU10, OpenAPI y #79/#93. | Para una asignación nueva, la API valida que microruta, programación y horario estén activos y comprueba que la ventana quede dentro del horario programado. Desactivar rutas no altera asignaciones existentes. | Microruta, programación y horario activos; ventana dentro del día y horario programados. | Microruta, programación u horario inactivo, o ventana fuera del horario programado. | Jerarquía e integridad de rutas implementadas en VIN-027/#79; condición de actividad implementada en VIN-30/#93. |
| Conflictos de horario | HU10, OpenAPI (POST `/assignments`, implementado), #93 y tabla `assignment`. | C1/Asignaciones valida transaccionalmente y responde `409`; #93 se cerró el 4 de diciembre de 2026. | Dos asignaciones del mismo recurso en horarios adyacentes `[inicio, fin)` no se cruzan. | Dos asignaciones vigentes del mismo vehículo, conductor, cuadrilla o microruta con intervalo solapado: rechazar. | El backend cubre conflictos genéricos de asignación; esto no define condiciones adicionales para HU11. |
| Compatibilidad conductor–vehículo–microruta | HU10 y [comentario de decisión en #93](https://github.com/Univalle-P-I/VINTRA/issues/93#issuecomment-7398862163). El modelo y OpenAPI no registran licencia profesional ni una matriz de compatibilidad. | La selección de conductor, vehículo y microruta queda a cargo del operador. La API valida estado, disponibilidad y conflictos, pero no certifica compatibilidad automática. | El operador selecciona los recursos; la API crea la asignación si pasa sus validaciones. | Recurso inactivo/no disponible o con solapamiento vigente. | Decisión del MVP aceptada en #93 e implementada en VIN-30: selección manual. Una futura validación automática sería otro alcance, no un pendiente de este ticket. |
| Estructura y composición de cuadrilla | HU5/HU6, #76, schema `SetCrewMembers` y contrato `CreateAssignment`. | El payload v1 no recibe `crewId`: la cuadrilla se deriva de la asociada al conductor; se validan la disponibilidad y conflictos de sus integrantes activos. Si no hay cuadrilla asociada, el contrato permite asignar al conductor y validar su disponibilidad. | La respuesta incluye la cuadrilla derivada del conductor y todos sus integrantes activos disponibles. | Enviar `crewId` al payload v1 o intentar asignar cuando una persona requerida no tenga disponibilidad. | Modelo implementado según VIN-024/#76 y contrato aplicado por #93. El MVP no impone mínimo, máximo ni roles de integrantes. |
| Segundo recorrido de 7 yd³ | HU11 y #83; el seeder `007_insert_vehicle_type.sql` incluye `7YD`, pero un catálogo no aprueba la regla. #83 sigue abierto sin comentarios ni fuente de decisión al 6 de diciembre de 2026. | La API aplica conflictos genéricos de asignación, pero no identifica segundos recorridos ni valida su elegibilidad. | No hay un caso funcional aprobado para validar HU11. En la asignación genérica, un vehículo `7YD` puede tener ventanas no solapadas; eso no habilita HU11. | El backend rechaza dos asignaciones vigentes del mismo vehículo con ventanas solapadas; esta validación genérica no cubre el resto de la regla HU11. | **Diferida y fuera del MVP actual:** falta una fuente aprobada para confirmar capacidad, condición “cuando sea necesario”, relación con jornada y criterio de conflicto. Reabrir cuando Producto/Operaciones aporte una decisión aprobada. |

## Ajuste de HU10/HU11/HU12

- **HU10:** el contrato fija los identificadores y ventanas. #93 cerró el
  validador técnico de estados, disponibilidad y conflictos, y dejó por escrito
  que la selección de conductor, vehículo y microruta es manual. La API no
  certifica compatibilidad automáticamente; ese comportamiento corresponde a
  la decisión vigente del MVP.
- **HU11:** queda diferida y fuera del MVP actual según el criterio de #83. Si
  se aprueba en una iteración futura, cada recorrido podría representarse como
  una asignación con su propio intervalo; el contrato v1 no incluye
  `tripNumber`, y esa representación por sí sola no cubre elegibilidad ni
  límites por jornada.
- **HU12:** la auditoría registra cuándo cambió la asignación, qué cambió, el
  estado anterior/nuevo cuando aplique y quién hizo el cambio. No sustituye la
  validación de HU10 ni añade datos de dominio que HU12 no solicite.

## Estado de aprobaciones y decisiones

| Decisión | Responsable | Resultado | Fecha |
| --- | --- | --- | --- |
| Catálogo/transiciones de vehículo | C2/Flota; #75 | #75 cerrado con criterios completos; matriz publicada en OpenAPI y en la documentación del módulo. | Aceptada en VIN-023 |
| Estado de ruta/programación y efecto de inactivación | C1/Asignaciones; #93 | La API rechaza asignaciones nuevas a microrutas, programaciones y horarios inactivos; las existentes no se cancelan | Implementado en VIN-30/#93 |
| Disponibilidad de recolectores y cuadrilla, además del conductor | C3/Personal + C1/Asignaciones; #76/#93 | `staff_availability` persiste ventanas; la asignación valida cobertura del conductor y cada integrante activo de la cuadrilla derivada | Implementado en VIN-024/#76 y VIN-30/#93 |
| Conflicto por vehículo/conductor/cuadrilla/microruta y estado de asignación | C1/Asignaciones + C4/QA; #93 | Conflictos transaccionales por recursos vigentes y ventanas semiabiertas; solicitudes simultáneas no crean doble reserva | Implementado según VIN-30/#93 |
| Compatibilidad conductor–vehículo–microruta | Producto/Operaciones; decisión en comentario de #93 | La selección queda a cargo del operador; la API valida estados, disponibilidad y conflictos sin certificación automática | Decisión de MVP aceptada e implementada en #93 |
| Cuadrilla derivada y composición mínima/máxima | C1/Asignaciones + C3/Personal; contrato v1 y #76/#93 | La cuadrilla se deriva del conductor; no se aplica mínimo, máximo ni roles obligatorios | Implementado según el modelo vigente; no hay una regla adicional pendiente |
| Regla operativa del segundo recorrido (cuándo, jornada y conflicto) | Producto/Operaciones + C1/Asignaciones + C4/QA; decisión y fuente en #83 | #83 sigue abierto sin comentarios ni fuente aprobada; VIN-032 aplica el criterio de diferimiento | Diferida y fuera del MVP actual; reabrir con fuente aprobada |

Si Producto/Operaciones aprueba HU11 en el futuro, adjuntar la fuente en #83 y
actualizar este documento, el backlog y los criterios de la HU antes de
implementarla. Los casos de API se implementan y validan en sus issues técnicos;
la documentación de reglas no sustituye su CI.
