# Arquitectura backend de VINTRA

## Estado y alcance

Este documento propone cómo organizar el backend para el MVP de coordinación de rutas de recolección. El diseño original se basó en documentación del repositorio, las HUs 1–12, issues #53–#93 y las propuestas de las PR #47, #49 y #50. Para ejecutar la versión actual, usa la [guía del backend](../backend/README.md).

La implementación actual de `develop` contiene NestJS y conecta PostgreSQL mediante TypeORM y su driver `pg`, según [`backend/src/app.module.ts`](../backend/src/app.module.ts). Las alternativas de acceso directo con `pg` y las decisiones formales de dominio siguen sujetas al issue #54. Este diseño mantiene el acceso a datos detrás de repositorios para que la decisión no invada los módulos.

No se consideran implementadas las funciones solo descritas en planes. El MVP se centra en administración de usuarios/roles, vehículos, personal/cuadrillas/disponibilidad, rutas y asignación/seguimiento de operaciones cuando lo aprueben las HUs. GPS en vivo, ETA, mapa ciudadano, notificaciones, reportes avanzados y servicios externos requieren decisión y no se incluyen como alcance confirmado.

## Criterios de diseño

- Monolito modular en NestJS: un despliegue y una API, con módulos separados por dominio. No hay evidencia que justifique microservicios.
- API REST con el contrato normativo OpenAPI v1.0.0 de `docs/openapi.yaml`. Los módulos se comunican mediante servicios de aplicación y puertos internos; no se conectan directamente a tablas de otros módulos.
- PostgreSQL como base relacional. Las migraciones y OpenAPI v1 fijan geometrías PostGIS en SRID 4326 y GeoJSON para rutas/posiciones; la integración de handlers sigue pendiente. GPS en vivo, ETA y proveedores externos no quedan aprobados por ese formato.
- Persistencia desacoplada de la lógica. TypeORM es lo que implementa la PR #47; falta aprobarlo formalmente frente a `pg` (#54). Migraciones versionadas; no crear esquema automáticamente en producción.
- Configuración externa y validada al arrancar. Hosts, puertos, URLs, CORS, credenciales y claves provienen del entorno/secret manager. No fijar valores operativos ni secretos en código, imágenes, documentación de ejemplo o workflows.
- Las reglas con cifras, estados, horarios, compatibilidades y límites solo se incorporan después de la aprobación de producto/dominio (#53, #58, #64).

## Vista de componentes

```mermaid
flowchart LR
  UI[React + Vite] -->|HTTPS / JSON| API[NestJS REST API]
  API --> AUTH[Auth y permisos]
  API --> USERS[Usuarios y roles]
  API --> FLEET[Vehículos y disponibilidad]
  API --> PEOPLE[Personal, cuadrillas y turnos]
  API --> ROUTES[Rutas y sectores]
  API --> OPS[Asignaciones y órdenes]
  AUTH --> DB[(PostgreSQL)]
  USERS --> DB
  FLEET --> DB
  PEOPLE --> DB
  ROUTES --> DB
  OPS --> DB
  API --> OBS[Logs, métricas y health checks]
```

El dibujo representa módulos propuestos, no funcionalidades ya entregadas. Los nombres y límites finales dependen de la depuración de HUs (#55) y del modelo aprobado (#63).

## Módulos y responsabilidades

| Módulo | Responsabilidad del MVP | Dependencias principales |
| --- | --- | --- |
| `health` | Liveness del proceso y readiness de la base de datos en rutas distintas. | Conexión de base de datos |
| `auth` | Implementar el Bearer JWT, sesiones y recuperación definidos por OpenAPI; aplicar la autorización por operación. | Usuarios, configuración de seguridad |
| `users` | Identidad y estado de las cuentas que el MVP requiera. | Roles; definición de alcance #53, matriz #70 |
| `roles` | Roles `ADMIN`, `OP`, `DRIVER` y allowlists por operación de OpenAPI v1. | Matriz `x-vintra-roles` |
| `vehicles` | Registro, consulta, estado operativo y disponibilidad de vehículos. | Reglas de dominio #58 |
| `staff` | Personal y cuadrillas; el diccionario propone `crew`, `crew_member` y un conductor relacionado con datos de usuario. | Reglas #58; revisar duplicidad de nombres y perfiles con BD |
| `routes` | Macrorutas, microrutas, barrios atendidos, orden de visita y horarios semanales según el diccionario remitido por BD. | HUs depuradas; confirmar PostGIS y reglas espaciales |
| `assignments` | Asignar recursos a una operación con validación de conflictos y transacción. | Vehículos, personal, ruta y reglas aprobadas |
| `work-orders` | Representar y consultar la orden derivada de una asignación si HU85/alcance lo confirma. | Asignaciones |
| `audit` | Registrar quién cambió una asignación, cuándo y valores anterior/nuevo. | Autorización, asignaciones (#84) |

El diccionario remitido por BD propone `vehicle_position` ligado a una asignación en curso. Eso introduce ubicación GPS; frecuencia, retención, visibilidad, privacidad y alcance de seguimiento siguen por validar en #91. Mapas públicos, ETA, notificaciones e indicadores no se asumen.

## Flujo interno de una asignación

1. El controlador valida el contrato HTTP; DTOs validan forma, tipos y campos admitidos.
2. La capa de aplicación verifica identidad/permisos y carga los recursos necesarios por interfaces de repositorio.
3. El servicio aplica las reglas aprobadas de disponibilidad, estado y conflictos de horario. La selección de conductor, vehículo y microrruta es manual; la API no certifica compatibilidad entre ellos.
4. Una transacción guarda la asignación y su auditoría. Antes de revisar conflictos, el servicio bloquea el vehículo, el conductor, la cuadrilla y sus integrantes activos, la programación, el horario y la microrruta; después vuelve a cargar los recursos y valida bajo esos bloqueos.
   Las escrituras de disponibilidad bloquean al conductor o integrante correspondiente. La migración 040 agrega un índice único parcial para la misma programación y hora inicial en asignaciones activas `SCHEDULED`/`IN_PROGRESS`;
   ese índice no reemplaza los bloqueos ni representa por sí solo todos los solapamientos de intervalos.
5. La API devuelve el recurso creado o un error de dominio estable. No devuelve SQL, stack traces ni secretos.

HU11/#83 queda diferida fuera del MVP actual por falta de fuente aprobada. Las reglas de capacidad, jornada, duración y estados no deben codificarse como constantes arbitrarias; reconsiderar HU11 cuando Producto/Operaciones adjunte una decisión verificable.

## Configuración, errores y trazabilidad

- Leer configuración por un módulo único de configuración; fallar al iniciar si falta una variable obligatoria o tiene formato inválido. Mantener `.env.example` solo con nombres y marcadores inocuos, jamás contraseñas reutilizables.
- Diferenciar health del proceso (`/health`) de readiness/dependencia de base (`/health/db`) según contrato v1. No exponer cadena de conexión ni detalles internos.
- Respuesta de error uniforme: código estable, mensaje legible, detalles de validación seguros y `requestId`. No filtrar datos personales.
- Logs estructurados a stdout con nivel configurable; enmascarar credenciales/tokens y evitar cuerpos con datos sensibles. Registrar auditoría de cambios de negocio aparte de logs técnicos.
- No añadir colas, caché, servicios GIS ni proveedores externos sin requisito y decisión explícitos.

## Desarrollo, CI y despliegue

La PR #47 propone el esqueleto NestJS, Compose, conexión PostgreSQL y health checks. Sus cambios siguen en revisión. La guía de VPS y los workflows describen SSH/SCP para publicar frontend; no se encontró un pipeline de despliegue backend confirmado. El backend debe integrarse al mecanismo existente tras validar issue #90, sin declarar completado un despliegue que no existe.

El pipeline debe instalar dependencias de forma reproducible, compilar, ejecutar lint y pruebas, medir cobertura y ejecutar el análisis SonarQube existente. La integración de backend en CI está pendiente (#69): el workflow backend actual es marcador de posición; Sonar no sustituye pruebas ni el quality gate. Tokens de Sonar y despliegue deben venir de secretos de GitHub. No imprimirlos en logs.

Antes de producción: validar configuración por entorno, migraciones revisadas y reversibles, readiness, logs, backups/restauración y procedimiento de rollback. Evitar `synchronize` automático de ORM en producción.

## Dependencias y orden de implementación

1. Aprobar alcance/actores y depurar HUs (#53, #55).
2. Aprobar stack y ORM (#54); implementar la autenticación y permisos ya fijados en OpenAPI (#70/#71).
3. Validar reglas de dominio no cubiertas por el contrato (#58) y cerrar modelo/diccionario (#63/#64); integrar y adaptar implementaciones al contrato v1 (#66).
4. Migraciones y configuración reproducible (#65, #68).
5. CI/quality gate y despliegue de staging (#69, #90).
6. Funcionalidades por dependencia: usuarios/permisos, vehículos, personal/cuadrillas, rutas, asignaciones, órdenes y auditoría (#71–#85, #93).

Los detalles y criterios de aceptación se documentan en BACKEND_TASKS.md. Las decisiones que requieren aprobación se registran en ARCHITECTURE_DECISIONS.md; ambos documentos se proponen en PR separadas para mantener cambios pequeños.

## Alineación con diccionario remitido por Base de Datos

El archivo recibido describe una propuesta de entidades de integración. El
backend consume el DDL vigente y la API de `docs/openapi.yaml`; si una propuesta
antigua tiene campos distintos, las PR/tickets posteriores se adaptan al
contrato v1 y coordinan con BD las migraciones requeridas.

Quedan como asuntos de dominio/implementación, no como decisiones abiertas de
API: reglas detalladas de compatibilidad y disponibilidad, privacidad/retención
de posiciones, concurrencia en asignaciones y consistencia transaccional de la
relación cuenta/datos personales. La operación v1 de asignación sí referencia
`microrouteScheduleId` y no expone `crewId` ni `tripNumber`.

La hoja propone Argon2id para contraseñas y hashes SHA-256 de tokens de sesión/reset. OpenAPI ya fija el contrato HTTP Bearer JWT, login, refresh, recuperación y roles; parámetros criptográficos y endurecimiento de sesión se cierran en implementación. ORM y migraciones también quedan sujetos a #54/#65.

## Fuentes y límites

Fuentes revisadas: `README.md`, `CONTRIBUTING.md`, `docs/arquitectura/README.md`, `docs/backend/README.md`, `docs/modelado/README.md`, `docs/SONARQUBE.md`, `docs/infraestructura/VPS.md`, PR #47/#49/#50, issues #53–#93 y tablero Trello (HUs, sprints, tarjetas de modelo, decisiones, skeleton y DevOps). Hay discrepancias entre estos materiales; los issues de validación anteriores son el criterio para resolverlas. No se pudo comprobar en ejecución el estado real del VPS ni la aceptación final de todas las HUs.
