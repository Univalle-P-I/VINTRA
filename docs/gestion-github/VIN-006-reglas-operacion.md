# VIN-006 — Reglas de operación que afectan al dominio

**Respecto a HU11/#83:** queda diferida y fuera del MVP actual porque no hay una
decisión ni fuente operativa aprobada. Reabrir la regla solo cuando
Producto/Operaciones registre esa evidencia. Las demás filas conservan sus
pendientes y estados propios.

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
  y no tiene comentarios ni fuente de decisión (verificado el 5 de diciembre de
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
  cuadrilla.
  #79 está cerrado y cubre existencia/relación padre, pero no decide el efecto
  de desactivar una ruta al asignar.

**Decisión para VIN-032:** no incluir el segundo recorrido en el MVP actual y
dejar HU11 diferida. No se encontró aprobación ni fuente operativa adjunta en
#83 para resolver capacidad, cuándo se permite, jornada y conflictos. Esto
aplica el criterio de aceptación del ticket; no afirma que la operación sea
inválida en general. Las fuentes tampoco definen duración de jornada, tiempo de
traslado, máximo de viajes por jornada ni excepciones, por lo que no se deben
inventar esos límites.

**Comportamiento existente:** el catálogo incluye el tipo `7YD` y la API
genérica de asignaciones permite asociar vehículos a ventanas propias. El
backend ya rechaza ventanas solapadas para el mismo vehículo entre asignaciones
vigentes y permite ventanas consecutivas. No identifica un viaje como “segundo”,
no restringe esa operación a `7YD` y no limita viajes por jornada. Ese control
genérico de conflictos no constituye implementación ni aprobación de HU11.

## Matriz de reglas y evidencia

| Regla | Fuente disponible | Responsable/validador | Ejemplo válido para validar | Ejemplo inválido para validar | Pendiente de decisión funcional |
| --- | --- | --- | --- | --- | --- |
| Estado de vehículo | HU3, #75 cerrado con los criterios de aceptación completos, enum `vehicle_status` de `007_create_vehicle.sql` y matriz publicada en OpenAPI y `backend/src/vehiculos/README.md`. | La matriz del módulo `estado-vehiculo.rules.ts` define las transiciones; `isVehicleAssignable` bloquea estados distintos de `AVAILABLE` y vehículos inactivos. Las pruebas unitarias verifican transiciones permitidas y rechazadas. La decisión de VIN-023 queda registrada en #75 y su contrato técnico en OpenAPI. | Vehículo activo en `AVAILABLE` se ofrece como asignable. | Vehículo `OUT_OF_SERVICE` o `MAINTENANCE` se rechaza para una asignación nueva; `OUT_OF_SERVICE` solo puede volver a `MAINTENANCE`. | VIN-023 no tiene decisión funcional pendiente en el repositorio. El efecto de inactivar una ruta y el impacto sobre asignaciones ya existentes no forman parte de esta matriz y deben tratarse en sus respectivos tickets. |
| Estado y disponibilidad del personal | HU5/HU6, #76, migraciones `014`–`016`, las nuevas `038`–`039` y schemas de disponibilidad de OpenAPI. | `GET/PUT` persiste ventanas de conductores e integrantes; crear asignación exige que el conductor y cada miembro activo de su cuadrilla tengan una ventana `isAvailable=true` que cubra el intervalo completo. Las ventanas no se solapan y se editan transaccionalmente. | Conductor e integrantes activos con ventanas disponibles que cubren la asignación. | Conductor o miembro activo con `isAvailable=false` o sin cobertura disponible. | No hay un mínimo funcional aprobado de integrantes por cuadrilla; esta validación no inventa uno. Si se requiere, definirlo en Operaciones/HU antes de añadir la regla. |
| Estado de ruta y programación | HU7–HU9, #79 y schemas `Microroute`/`Schedule` con `isActive` en OpenAPI. | C2/Rutas valida existencia, relación padre e integridad de barrios conforme a #79; C1/Asignaciones valida que el `microrouteScheduleId` exista. No hay regla contractual que diga si `isActive=false` bloquea asignación. | Microruta existente con programación semanal existente. | Microruta inexistente o sin padre válido. | Producto/Operaciones y C2 deben decidir si una microruta/programación inactiva bloquea nuevas asignaciones y el efecto sobre las existentes. #79 no lo resuelve. |
| Conflictos de horario | HU10, OpenAPI (POST `/assignments`, implementado), #93 y tabla `assignment`. | C1/Asignaciones valida transaccionalmente y responde `409`; #93 se cerró el 4 de diciembre de 2026. | Dos asignaciones del mismo recurso en horarios adyacentes `[inicio, fin)` no se cruzan. | Dos asignaciones vigentes del mismo vehículo, conductor, cuadrilla o microruta con intervalo solapado: rechazar. | El backend cubre conflictos genéricos de asignación; esto no define condiciones adicionales para HU11. |
| Compatibilidad conductor–vehículo | HU10 y #93 exigen compatibilidad; el modelo y OpenAPI no registran licencia profesional ni matriz de vehículos permitidos. | La API actual no automatiza ni certifica compatibilidad; permite la selección manual si las demás reglas se cumplen. Producto/Operaciones debe registrar si acepta ese límite en HU10. | Una combinación que una fuente aprobada declara compatible. | Una combinación que esa fuente declara incompatible; sin la fuente no hay resultado automático verificable. | **Pendiente de aprobación:** registrar en HU10 si se acepta la revisión manual o definir una fuente/modelo verificable antes de automatizar. No inferir compatibilidad por capacidad ni por pertenencia a cuadrilla. |
| Estructura y composición de cuadrilla | HU5/HU6, #76, schema `SetCrewMembers` y contrato `CreateAssignment`. | En v1 la UI no envía cuadrilla en `CreateAssignment`: se deriva de la cuadrilla actual del conductor. C3/Personal valida asociación de integrantes; C1/Asignaciones deriva la cuadrilla y detecta sus conflictos; C4/QA prueba #76/#93. | Asignar un conductor vinculado a una cuadrilla registrada; respuesta deriva esa misma cuadrilla. | Enviar `crewId` adicional al contrato v1, o elegir un conductor sin cuadrilla válida si Producto confirma que se exige cuadrilla. | HU10 suministrada pide seleccionar la cuadrilla por separado, en conflicto con OpenAPI. Actualizar HU10/Frontend para derivarla del conductor. No fijar mínimo/máximo de recolectores ni roles sin decisión de Operaciones. |
| Segundo recorrido de 7 yd³ | HU11 y #83; el seeder `007_insert_vehicle_type.sql` incluye `7YD`, pero un catálogo no aprueba la regla. #83 sigue abierto sin comentarios ni fuente de decisión al 5 de diciembre de 2026. | La API aplica conflictos genéricos de asignación, pero no identifica segundos recorridos ni valida su elegibilidad; no hay caso funcional aprobado para C4/QA. | No hay un caso funcional aprobado para validar HU11. En la asignación genérica, un vehículo `7YD` puede tener ventanas no solapadas; eso no habilita HU11. | El backend rechaza dos asignaciones vigentes del mismo vehículo con ventanas solapadas; esta validación genérica no cubre el resto de la regla HU11. | **Diferida y fuera del MVP actual:** falta una fuente aprobada para confirmar capacidad, condición “cuando sea necesario”, relación con jornada y criterio de conflicto. Reabrir con decisión de Producto/Operaciones. |

## Ajuste de HU10/HU11/HU12

- **HU10:** el contrato fija los identificadores y ventanas. #93 cerró el
  validador técnico de disponibilidad y conflictos; la API aún no certifica
  compatibilidad. Producto/Operaciones debe registrar la decisión aplicable a
  HU10 antes de prometer compatibilidad automática.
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
| Efecto de inactivar ruta al asignar | C2/Rutas; #79 | No definido por VIN-023 ni por la matriz de estados de vehículo. | Pendiente |
| Disponibilidad de recolectores y cuadrilla, además del conductor | C3/Personal + Producto; #76 y contrato OpenAPI | La implementación vigente usa `staff_availability`, migraciones 038–039, endpoints y validación para cada integrante activo | Implementado; conservar este modelo unificado al integrar cambios de #93 |
| Conflicto por vehículo/conductor/cuadrilla, ventanas y estado de asignación | C1/Asignaciones + C4/QA; #93 | OpenAPI define conflicto transaccional; #93 se cerró el 4 de diciembre de 2026 | Implementado según el alcance de #93 |
| Fuente de habilitación conductor–vehículo y automatización o revisión manual | Producto/Operaciones + C3/Personal; registrar en HU10 | La API permite selección manual y no certifica compatibilidad; aceptar ese límite o definir una fuente verificable | Pendiente de aprobación; #93 ya está cerrado |
| Contradicción de selección de cuadrilla y mínimo/roles de composición | C1/Asignaciones + C3/Personal; ajustar HU10 y, si hace falta, HU5/HU6 | OpenAPI deriva cuadrilla del conductor y no define mínimos/roles | Pendiente de alinear HU10; mínimos solo si Operaciones los requiere |
| Regla operativa del segundo recorrido (cuándo, jornada y conflicto) | Producto/Operaciones + C1/Asignaciones + C4/QA; decisión y fuente en #83 | #83 sigue abierto sin comentarios ni fuente aprobada; VIN-032 aplica el criterio de diferimiento | Diferida y fuera del MVP actual; reabrir con fuente aprobada |

Si Producto/Operaciones aprueba HU11 en el futuro, adjuntar la fuente en #83 y
actualizar este documento, el backlog y los criterios de la HU antes de
implementarla. Los casos de API se implementan y validan en sus issues técnicos;
la documentación de reglas no sustituye su CI.
