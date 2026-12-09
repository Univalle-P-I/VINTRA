# VIN-003 — Mapeo de HU1–HU12 al backlog ejecutable

**Estado:** propuesta para revisión de Product/profesor. Las prioridades son sugeridas; las reglas definitivas de HU10/VIN-30 están en [REGLAS-VIN-30-MVP.md](REGLAS-VIN-30-MVP.md).

**Contrato API:** la PR #151 ya integró `docs/openapi.yaml` v1.0.0 como contrato
normativo para rutas, payloads, errores y permisos; los tickets y PR posteriores
se adaptan a ese contrato. La confirmación de consumo por Frontend permanece
como criterio pendiente de #66 y debe registrarse allí antes de cerrar el issue.

## Mapeo y decisiones

| Historia | Resultado y fichas ejecutables | Prioridad | Alineación de contrato/negocio |
| --- | --- | --- | --- |
| HU1 | Acceso: roles/matriz [#70](https://github.com/Univalle-P-I/VINTRA/issues/70) → autenticación [#71](https://github.com/Univalle-P-I/VINTRA/issues/71). El login visual llegó en [PR #52](https://github.com/Univalle-P-I/VINTRA/pull/52); el backend de la rama revisada ya implementa autenticación real y permisos por operación. | P1 | Adaptar #70/#71 a roles por operación y Bearer JWT de OpenAPI v1; el cliente no envía su rol. |
| HU2 | Registro/API [#72](https://github.com/Univalle-P-I/VINTRA/issues/72), listado [#73](https://github.com/Univalle-P-I/VINTRA/issues/73) y formulario [#74](https://github.com/Univalle-P-I/VINTRA/issues/74). | P0 | Las operaciones de vehículos están implementadas; adaptar y validar las pantallas contra los campos, filtros y reglas de OpenAPI v1. |
| HU3 | Estado y disponibilidad de vehículos [#75](https://github.com/Univalle-P-I/VINTRA/issues/75); integración [#86](https://github.com/Univalle-P-I/VINTRA/issues/86). | P0 | Implementado: usar los enums y transiciones v1; la API rechaza vehículos inactivos o que no estén `AVAILABLE` en asignaciones nuevas. |
| HU4 | Gestión de personal/cuadrillas [#76](https://github.com/Univalle-P-I/VINTRA/issues/76); pantallas en [#77](https://github.com/Univalle-P-I/VINTRA/issues/77). | P0 | Adaptar formularios y agregar la migración que requiera `PUT /cuadrillas/{id}/members`; no inventar otro esquema de request. |
| HU5 | Disponibilidad y planificación, implementadas en #76/#77 y aplicadas en asignaciones por #93. | P0 | Implementado: consumir ventanas contractuales v1 para conductor e integrantes activos de la cuadrilla derivada. La selección manual de recursos, sin certificación automática de compatibilidad, fue aceptada en #93. |
| HU6 | Recolector, cuadrilla y disponibilidad, consolidados con HU5 en #76/#77. | P0 | Usar `memberAccountIds` para composición y las ventanas por conductor/integrante de OpenAPI; la asignación valida la disponibilidad de todos los miembros activos de la cuadrilla derivada. |
| HU7 | Jerarquía de rutas: modelo [#78](https://github.com/Univalle-P-I/VINTRA/issues/78) → API [#79](https://github.com/Univalle-P-I/VINTRA/issues/79) → pantallas [#80](https://github.com/Univalle-P-I/VINTRA/issues/80). | P1 | Las rutas v1 están implementadas; adaptar la pantalla a los campos requeridos, incluidos código y geometría. |
| HU8 | Barrios/rutas en #78/#79/#80. | P1 | Las rutas y asociaciones de barrios están implementadas; mapear PostGIS SRID 4326 a GeoJSON y coordinar la fuente/catálogo sin cambiar el contrato. |
| HU9 | Mapa y posiciones están descritos por OpenAPI v1; [#91](https://github.com/Univalle-P-I/VINTRA/issues/91) cubre alcance operativo adicional. | P3, diferible | `GET /map-data` está implementado para geometrías y posiciones ya registradas; captura e historial de posiciones siguen pendientes. Frecuencia, retención y proveedor se resuelven en #91. |
| HU10 | Asignación: modelo [#81](https://github.com/Univalle-P-I/VINTRA/issues/81) → API transaccional [#93](https://github.com/Univalle-P-I/VINTRA/issues/93), tablero [#82](https://github.com/Univalle-P-I/VINTRA/issues/82), orden [#85](https://github.com/Univalle-P-I/VINTRA/issues/85) y aceptación [#87](https://github.com/Univalle-P-I/VINTRA/issues/87). | P0 | Implementado conforme a OpenAPI v1: `driverId`, `microrouteScheduleId`, `vehicleId` e intervalo; la cuadrilla se deriva del conductor y no se envía `crewId`. #93 acepta selección manual sin matriz automática de compatibilidad. HU11/#83 se mantiene diferida por separado. |
| HU11 | Segundo recorrido de camión de 7 yd³ en [#83](https://github.com/Univalle-P-I/VINTRA/issues/83). La HU suministrada solicita esa capacidad; #53 confirma alcance general, pero no la regla operativa. #83 sigue sin una decisión o fuente aprobada. | Diferida; fuera del MVP actual conforme al criterio de aceptación de #83 | Reabrir solo cuando Producto/Operaciones registre en #83 una fuente y defina capacidad, cuándo se permite, jornada y conflictos. No agregar `tripNumber`; el conflicto genérico por ventanas ya existe, pero no habilita el segundo recorrido. |
| HU12 | Auditoría de cambios de asignación [#84](https://github.com/Univalle-P-I/VINTRA/issues/84), dependiente de #70/#81/#93. | P2 | Usar `GET /assignments/{assignmentId}/history` y roles v1; #84 concreta retención y alcance operativo sin ampliar la respuesta. La auditoría registra decisiones de asignación, no valida por sí sola las reglas de dominio. |

## Dependencias de producto y ejecución

- Alcance, actores y glosario: [#53](https://github.com/Univalle-P-I/VINTRA/issues/53); reglas operativas: [#58](https://github.com/Univalle-P-I/VINTRA/issues/58).
- Stack/arquitectura: [#54](https://github.com/Univalle-P-I/VINTRA/issues/54), documentación canónica [#62](https://github.com/Univalle-P-I/VINTRA/issues/62).
- UX: navegación [#59](https://github.com/Univalle-P-I/VINTRA/issues/59) → wireframes [#60](https://github.com/Univalle-P-I/VINTRA/issues/60).
- Datos: modelo [#63](https://github.com/Univalle-P-I/VINTRA/issues/63) → diccionario [#64](https://github.com/Univalle-P-I/VINTRA/issues/64) → migración [#65](https://github.com/Univalle-P-I/VINTRA/issues/65); contrato API [#66](https://github.com/Univalle-P-I/VINTRA/issues/66).
- Plataforma: workflow/trazabilidad [#67](https://github.com/Univalle-P-I/VINTRA/issues/67), entorno [#68](https://github.com/Univalle-P-I/VINTRA/issues/68), CI [#69](https://github.com/Univalle-P-I/VINTRA/issues/69).

Orden sugerido: validar las reglas fuera del contrato (#53/#58), completar la aceptación conjunta en #66, cerrar las brechas de composición/posiciones y adaptar las pantallas; ejecutar la integración y entrega (#86–#90). #91, #83 y #84 conservan sus prioridades de producto, pero cualquier implementación de sus operaciones se ajusta a OpenAPI v1.

## Duplicados, tarjetas y PR

- HU5/HU6 se solapan en personal/disponibilidad: un solo resultado de dominio en #76 y pantallas coordinadas en #77.
- HU7–HU9 se separan por modelo/API/pantalla; el mapa es opcional y no bloquea la planificación básica.
- HU10 se divide por responsabilidad técnica y dependencia entre #81, #93, #82 y #85. #87 valida el flujo; no duplica implementación.
- Las tarjetas BD 3/6/7 se trazan a #63/#64/#65; Stack 8/9 a #62/#68; UX 1/2 a #59/#60; DevOps 12/14 a #67/#69/#90. Las tarjetas de origen no se recrean como Issues.
- [PR #47](https://github.com/Univalle-P-I/VINTRA/pull/47) está fusionada y aporta base de entorno/CI. [PR #49](https://github.com/Univalle-P-I/VINTRA/pull/49) está abierta y es documental; no reemplaza la implementación de #68.
- PRs documentales enlazadas por sus fichas: arquitectura #94/#99 → #62; diccionario #95 → #64; API #96 → #66; propuesta de seguridad #97 → #70/#71; plan backend #98 → #90. La propuesta API previa de #96 quedó sustituida por el contrato v1 integrado en #151; la confirmación de Frontend en #66 sigue pendiente.
- [PR #52](https://github.com/Univalle-P-I/VINTRA/pull/52) ya integró landing/login visual; conservar #61 solo para sistema visual o trabajo institucional que aún falte.

## Pendientes para cerrar VIN-003

- Product/profesor confirma alcance y prioridades en #53/#58, roles en #70, y las decisiones de HU9/#91, HU11/#83 y HU12/#84.
- Milestones de HU1/HU11 asignados según la ficha: #70 → M2 y #83 → M5. Los demás Issues vinculados conservan los hitos planificados; revisar fechas y capacidad durante el planning.
- Mantener dependencias como números de Issue; actualizar las fichas si cambian los estados de PR o las decisiones del profesor.
