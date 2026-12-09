# Decisiones de arquitectura de VINTRA

## Cómo usar este registro

Una decisión marcada `Aceptada` debe estar respaldada por aprobación del equipo o evidencia del repositorio. `Propuesta` orienta el diseño pero no autoriza implementación. `Pendiente` requiere resolver el issue asociado. Este registro conserva el contexto de las propuestas #47/#49/#50; la implementación actual ya incluye NestJS, TypeORM, health checks y CI. Su existencia no da por aprobadas las decisiones funcionales pendientes.

## ADR-001 — Organizar backend como monolito modular

- **Estado:** Propuesta para aprobar en issue #54.
- **Contexto:** VINTRA tiene un único MVP, un backend que se integra con frontend, una DB PostgreSQL planeada y despliegue limitado. No hay requerimiento probado de despliegues autónomos por dominio.
- **Decisión propuesta:** NestJS organizado en módulos de dominio dentro de una API desplegable como unidad. Exponer REST; aislar acceso a persistencia mediante repositorios/interfaces.
- **Consecuencias:** Menos infraestructura inicial; se deben mantener límites entre módulos y evitar que controllers accedan a repositorios de otras áreas. Si escala más adelante, evaluar separación con evidencia.
- **Fuente:** PR #47 propone reemplazo de .NET por NestJS; user confirmó NestJS; issue #54 aprueba formalmente stack pendiente.

## ADR-002 — Framework backend: NestJS

- **Estado:** NestJS integrado en `backend/`; las decisiones de dominio siguen pendientes de aprobación.
- **Contexto:** El usuario confirmó NestJS como framework recomendado por documentación, frente a una tarjeta que mencionaba Express. PR #47 propone reemplazar backend .NET.
- **Decisión:** Diseñar backend nuevo sobre NestJS. No mantener dos backends paralelos como arquitectura objetivo.
- **Consecuencias:** Actualizar documentación/comandos CI/quality analysis de .NET a Node/Nest; conservar el historial de migración. Confirmar versiones soportadas y estructura final al fusionar PR.
- **Seguimiento:** Mantener las guías de ejecución y CI alineadas con NestJS; las referencias a .NET describen el contexto histórico de la migración.

## ADR-003 — Base relacional PostgreSQL

- **Estado:** PostgreSQL aparece en documentos y en el diccionario compartido por BD; confirmar elección de extensión y soporte en issue #54.
- **Contexto:** Las tarjetas/modelado y Compose contemplan PostgreSQL; el dominio requiere relaciones, restricciones, transacciones e integridad.
- **Decisión propuesta:** PostgreSQL relacional para datos operativos. El diccionario de BD propone PostGIS para macrorutas, microrutas, barrios y puntos de ubicación de vehículos.
- **Pendiente:** confirmar producto/arquitectura si se implementa GIS y seguimiento GPS, SRID, frecuencia, retención, privacidad y ambiente (#54/#58/#91). La propuesta del diccionario no equivale por sí sola a alcance aprobado.
- **Consecuencias:** Migraciones versionadas, FKs/constraints para invariantes, backups y manejo de concurrencia.

## ADR-004 — ORM o acceso con `pg`

- **Estado:** Pendiente; issue #54.
- **Contexto:** PR #47 contiene `@nestjs/typeorm` y driver `pg`; documento de PR #49 propone `pg` directo. Son enfoques diferentes para mapeo/migraciones, consultas y pruebas.
- **Opciones:** TypeORM por integración Nest y migraciones; `pg` directo para control explícito SQL; evaluar cualquier alternativa solo si issue lo permite.
- **Criterios:** Mantenibilidad del equipo, transacciones/locks para asignación, migraciones/reversión, compatibilidad con esquema relacional, seguridad de consultas, pruebas y soporte del stack.
- **Recomendación técnica:** Mantener interfaz de repositorio y resolver elección antes de B-09. Si no hay una razón concreta contra TypeORM, alinear doc con la implementación que ya propone #47; no declarar aceptada sin aprobación.

## ADR-005 — REST y contrato OpenAPI

- **Estado:** Contrato v1.0.0 definido en `docs/openapi.yaml` y `docs/API_SPECIFICATION.md`; su criterio de consumo por Frontend sigue pendiente de evidencia en #66.
- **Contexto:** React/Vite y Backend necesitan rutas, payloads, errores, validaciones y permisos estables para trabajar en paralelo.
- **Decisión:** REST/JSON versionada. OpenAPI v1.0.0 es la fuente normativa de rutas, request/response, formatos de error, autenticación Bearer, roles por operación y ejemplos. `/health` y `/health/db` son públicos y permanecen fuera de `/api/v1`.
- **Consecuencias:** Las PR/tickets posteriores adaptan handlers y pantallas al contrato integrado. `x-vintra-implementation-status` indica disponibilidad runtime, no carácter provisional. Un cambio incompatible requiere actualizar/versionar primero la API y planear migración de cliente.

## ADR-006 — Autenticación y permisos

- **Estado:** Handlers de autenticación y guards JWT/roles implementados; la disponibilidad y conformidad de cada operación se registra en OpenAPI.
- **Contexto:** Las operaciones de negocio requieren identidad autenticada, y el rol de la UI no es una fuente de autoridad. El enum del esquema contiene `ADMIN`, `OP` y `DRIVER`.
- **Decisión:** Usar Bearer JWT. Login recibe email y contraseña; la identidad y sus roles provienen del perfil persistido. Refresh rota tokens de un solo uso. Cada operación protegida declara allowlist `x-vintra-roles`; las públicas declaran `security: []`. `CITIZEN` no es un rol de v1.
- **Consecuencias:** Las pruebas de autorización verifican la política por operación. Los algoritmos de hash, secretos, vencimientos no fijados por OpenAPI, rate limits y parámetros de despliegue se resuelven con seguridad/infraestructura sin cambiar el contrato.

## ADR-007 — Geografía y rastreo

- **Estado:** Las rutas y `GET /map-data` implementan geometrías PostGIS en SRID 4326 y GeoJSON; el registro e historial de posiciones por asignación siguen pendientes.
- **Contexto:** Las migraciones espaciales existen. La API v1 cubre geometrías de rutas/barrios y posiciones vinculadas a asignaciones; esto no equivale a ETA ni a una plataforma GPS en vivo.
- **Decisión:** Los handlers v1 reciben/devuelven las formas GeoJSON y WGS84 descritas en `docs/openapi.yaml`, y mapean a las columnas espaciales existentes. Cualquier proveedor cartográfico, frecuencia de dispositivos, retención o ETA queda fuera del contrato publicado.
- **Consecuencias:** Las operaciones implementadas deben conservar el formato publicado y sus permisos; la captura de posiciones se implementará solo según el alcance aprobado. Cualquier cambio incompatible exige versionar API primero.

## ADR-008 — Configuración y secretos externos al código

- **Estado:** Requisito de implementación.
- **Contexto:** Entorno local, CI, staging y producción necesitan hosts, puertos, DB, CORS y tokens diferentes. Hay riesgo de exponer secretos al fijarlos en archivos fuente.
- **Decisión:** Leer configuración de variables/secret manager por entorno y validarla al inicio. No codificar URLs, puertos, credenciales, tokens, orígenes CORS ni límites operativos como valores universales. `.env.example` usa solo placeholders inocuos.
- **Consecuencias:** Configuración obligatoria ausente produce error claro al arrancar; CI usa secrets protegidos; no dejar credenciales funcionales por defecto.

## ADR-009 — Migraciones explícitas

- **Estado:** Propuesta para aprobación en #65.
- **Contexto:** El esquema evoluciona por PR y debe poder replicarse y revisarse en todos los entornos.
- **Decisión propuesta:** Migraciones versionadas y ejecutadas como paso explícito; desactivar sincronización automática de esquema en producción. Semillas para desarrollo con datos ficticios.
- **Consecuencias:** Cada cambio persistente requiere revisión y prueba desde DB limpia, incluyendo rollback razonable.

## ADR-010 — SonarQube como control de calidad complementario

- **Estado:** SonarQube analiza NestJS desde `.github/workflows/sonarqube.yml` e importa la cobertura de Jest.
- **Contexto:** CI instala dependencias, ejecuta lint, pruebas unitarias, e2e con PostgreSQL y compilación. La [guía de SonarQube](SONARQUBE.md) documenta el método y las restricciones del plan.
- **Decisión:** Mantener el servicio/configuración existentes y actualizarlo al código backend finalmente integrado; cubrir compilación, lint, pruebas y reporte de cobertura en CI. Hacer que quality gate requerido bloquee PR según política configurada.
- **Consecuencias:** Sonar no sustituye pruebas o revisión de seguridad. Verificar project key/base directory, exclusiones, cobertura importada y secreto de token antes de merge.

## ADR-011 — Despliegue y VPS

- **Estado:** Workflows de staging y producción definidos; la configuración real del VPS se valida en issue #90.
- **Contexto:** Los workflows se conectan por SSH y ejecutan Docker Compose con proyectos separados, `vintra-dev` y `vintra-main`. Las rutas de trabajo, variables y puertos publicados deben corresponder al entorno.
- **Decisión:** Mantener los secretos fuera del repositorio y la configuración independiente en cada directorio del VPS. Los dos entornos deben usar puertos de host diferentes; el nombre de proyecto de Compose separa redes y volúmenes, pero no reserva puertos distintos automáticamente.
- **Consecuencias:** Antes de declarar staging listo, verificar acceso, dominio, TLS, env, PostgreSQL privado, migraciones, backups, health y rollback. No copiar valores sensibles al repo.

## Insumo recibido del equipo de Base de Datos

El diccionario compartido es referencia para el modelo físico; no define el
contrato HTTP. Para API v1, `docs/openapi.yaml` es normativo y las PR/tickets de
implementación se ajustan a sus rutas, roles y payloads. Cuando el DDL no
persista una relación requerida por una operación publicada, la PR incorpora
la migración necesaria sin sustituir los campos del contrato.

La política v1 fija roles `ADMIN`, `OP` y `DRIVER`, usa `driverId`,
`microrouteScheduleId` y `vehicleId` para asignaciones y representa rutas con
GeoJSON WGS84. No se deben reabrir esas decisiones con base en una propuesta de
diccionario anterior. Privacidad, retención/dispositivo GPS y reglas de negocio
no expresadas por el contrato siguen en sus issues de dominio.

La decisión de ORM (`TypeORM` vs `pg`) sigue abierta en #54: el diccionario especifica tablas y tipos de PostgreSQL, no selecciona la herramienta de persistencia de NestJS.

## Registro de asuntos abiertos

| Asunto | Resolución requerida | Issue |
| --- | --- | --- |
| Alcance, actores y vocabulario | Validar HUs y quién opera | #53, #55 |
| TypeORM vs `pg` | Decisión razonada y aprobación | #54 |
| Endurecimiento de autenticación | Parámetros de credenciales/sesión, rate limits y despliegue seguros conforme a OpenAPI v1 | #54, #71 |
| Modelo y reglas de dominio | ERD, unidades, estados, capacidades y solapamientos | #58, #63–#64 |
| Seguimiento operativo | Privacidad, frecuencia, retención y entorno de captura, manteniendo rutas y GeoJSON de OpenAPI v1 | #91 |
| CI backend y Sonar | Pipeline con cobertura, quality gate y secretos | #69 |
| Backend en VPS | Validar estado real y ruta de despliegue | #90 |

## Fuentes

PR #47/#49/#50; issues #53/#54/#58/#63–#71/#90/#91; `CONTRIBUTING.md`, `docs/SONARQUBE.md`, `docs/infraestructura/VPS.md` y tablero Trello. Actualizar estado de cada ADR al quedar registrada la aprobación, no por aparición en un documento o tarjeta.
