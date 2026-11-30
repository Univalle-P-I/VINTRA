# Decisiones de arquitectura de VINTRA

## Cómo usar este registro

Una decisión marcada `Aceptada` debe estar respaldada por aprobación del equipo o evidencia del repositorio. `Propuesta` orienta el diseño pero no autoriza implementación. `Pendiente` requiere resolver el issue asociado. Las PR #47/#49/#50 se consideran integraciones futuras condicionadas a correcciones/merge; no son baseline actual de `develop`.

## ADR-001 — Organizar backend como monolito modular

- **Estado:** Arquitectura modular implementada en el código actual; formalización de la decisión sujeta a aprobación del equipo.
- **Contexto:** VINTRA cuenta con un backend que se integra con el frontend y utiliza PostgreSQL como sistema de persistencia. La organización del código requiere separar las responsabilidades funcionales para facilitar el mantenimiento y la evolución del sistema.
- **Decisión:** Organizar el backend como una aplicación modular desarrollada con NestJS, agrupando las funcionalidades en módulos independientes dentro de una misma API.
- **Evidencia:** El archivo `backend/src/app.module.ts` registra los módulos principales de la aplicación, incluyendo `RutasModule`.
- **Consecuencias:** Esta organización permite mantener una estructura centralizada y separar responsabilidades funcionales. A medida que se incorporen nuevos módulos, deberán conservarse límites claros entre sus componentes y responsabilidades.

## ADR-002 — Framework backend: NestJS

- **Estado:** Implementado en el código de la rama actual.
- **Contexto:** El proyecto utiliza NestJS como framework para desarrollar la API backend, aprovechando su estructura modular y sus mecanismos de organización de controladores, servicios y módulos.
- **Decisión:** Utilizar NestJS como framework principal para el desarrollo del backend de VINTRA.
- **Evidencia:** El archivo `backend/package.json` declara las dependencias de NestJS y sus herramientas de desarrollo. Además, `backend/src/app.module.ts` contiene la configuración principal de la aplicación.
- **Consecuencias:** El desarrollo, las pruebas, la compilación y la configuración del backend deben mantenerse alineados con el ecosistema de Node.js y NestJS. La integración observada corresponde al estado de la rama revisada.

## ADR-003 — Base de datos relacional PostgreSQL

- **Estado:** PostgreSQL configurado en la infraestructura y en la conexión del backend. Diseño físico y extensiones adicionales sujetos a consolidación.
- **Contexto:** VINTRA requiere un sistema de persistencia relacional que permita gestionar entidades, relaciones, restricciones e integridad de los datos.
- **Decisión:** Utilizar PostgreSQL como motor de base de datos del proyecto.
- **Evidencia:** El archivo `docker-compose.yml` define el servicio PostgreSQL 16. Por su parte, `backend/src/app.module.ts` configura la conexión mediante TypeORM con el tipo de base de datos `postgres`.
- **Diseño complementario:** El documento `docs/DATABASE_DESIGN.md` presenta una propuesta de entidades y relaciones basada en los insumos del equipo de Base de Datos.
- **Pendiente:** Consolidar y aprobar el modelo físico, así como determinar la necesidad de extensiones geoespaciales como PostGIS y sus condiciones de implementación.
- **Consecuencias:** La estructura de datos debe mantenerse alineada con el diseño aprobado y gestionarse mediante mecanismos controlados de evolución del esquema.

## ADR-004 — ORM y acceso a datos: TypeORM

- **Estado:** TypeORM implementado en la configuración actual del backend; formalización de la decisión arquitectónica sujeta a aprobación del equipo.
- **Contexto:** El proyecto contempla PostgreSQL como motor de persistencia. Durante la definición tecnológica se consideraron alternativas como TypeORM y el acceso directo mediante el controlador `pg`.
- **Decisión implementada:** La configuración actual del backend utiliza TypeORM para gestionar la conexión con PostgreSQL.
- **Evidencia:** `backend/package.json` declara las dependencias `typeorm`, `@nestjs/typeorm` y `pg`. Asimismo, `backend/src/app.module.ts` utiliza `TypeOrmModule.forRootAsync()` para configurar la conexión.
- **Configuración adicional:** Se encuentra habilitada la carga automática de entidades mediante `autoLoadEntities: true` y deshabilitada la sincronización automática del esquema mediante `synchronize: false`.
- **Consecuencias:** Los cambios en el esquema de persistencia deben realizarse de manera controlada. La existencia de TypeORM en el código refleja la implementación actual, pero no sustituye la aprobación formal de la decisión por parte del equipo.

## ADR-005 — REST y contrato OpenAPI

- **Estado:** Propuesta pendiente de contrato #66.
- **Contexto:** React/Vite necesita contrato de integración estable; issues piden API REST y documentación de request/response.
- **Decisión propuesta:** REST/JSON versionada y OpenAPI, errores comunes y validaciones publicadas desde backend.
- **Consecuencias:** Contratos probables se validan con frontend antes de implementar. Las rutas de recursos no se consideran finales hasta que modelo/HUs se aprueben.

## ADR-006 — Autenticación y permisos

- **Estado:** Parcialmente informado por el diccionario de BD; protocolo/flujo y permisos pendientes #54/#70/#71.
- **Contexto:** HU1 y Trello mencionan usuarios/roles. El diccionario propone `user_account`, perfiles/roles, hash Argon2id, sesiones con token hash SHA-256, bloqueo temporal y tokens de restablecimiento de un solo uso. No confirma transporte del token, expiraciones, canales de recuperación, identidad local/institucional ni permisos por operación.
- **Decisión:** No seleccionar JWT, OAuth, proveedor externo, cookie o flujo de recuperación por inferencia. Resolver mecanismo y amenaza/entorno antes de codificar.
- **Consecuencias:** Mantener endpoints de negocio protegidos; el frontend no define autoridad. La matriz de roles/acciones es requisito para B-13.

## ADR-007 — Geografía y rastreo

- **Estado:** Pendiente #54/#58/#91.
- **Contexto:** Recolección tiene contexto geográfico, pero “mapa de ruta”, “GPS en vivo”, “ETA” y “mapa ciudadano” implican capacidades y datos distintos. Trello #7 menciona PostGIS; aún falta aprobación de requisito.
- **Decisión:** No agregar PostGIS, proveedor de mapas, GPS, geocodificación ni ETA hasta completar un spike y decisión de alcance.
- **Consecuencias:** Modelo inicial admite sector/ruta y deja geometría opcional. Si se aprueba GIS, documentar SRID, datos, consulta, privacidad, frecuencia, precisión y costo.

## ADR-008 — Configuración y secretos externos al código

- **Estado:** Configuración externa implementada parcialmente; validación integral de variables y secretos pendiente de verificación.
- **Contexto:** Los entornos de desarrollo, integración continua, staging y producción requieren diferentes parámetros de conexión, configuración de servicios y credenciales.
- **Decisión:** Utilizar variables de entorno y secretos administrados por las herramientas de ejecución para configurar los servicios y evitar incorporar credenciales sensibles directamente en el código fuente.
- **Evidencia:** El archivo `backend/src/app.module.ts` utiliza `ConfigModule` y `ConfigService` para cargar parámetros de configuración. El archivo `docker-compose.yml` transmite variables de entorno a los servicios. Los workflows de GitHub Actions utilizan secretos para las conexiones SSH y el análisis de SonarQube.
- **Consideraciones:** La configuración actual incluye valores predeterminados para algunos parámetros, como el host y el puerto de la base de datos. Por tanto, todavía debe verificarse que las variables obligatorias se validen correctamente en cada entorno.
- **Consecuencias:** Cada entorno debe disponer de los parámetros necesarios para su funcionamiento. Las credenciales reales deben mantenerse fuera del control de versiones y administrarse mediante mecanismos seguros.

## ADR-009 — Migraciones explícitas de base de datos

- **Estado:** Sin implementación de migraciones identificada en la rama revisada.
- **Contexto:** La evolución del esquema de base de datos debe mantenerse controlada para permitir que los diferentes entornos utilicen estructuras consistentes.
- **Decisión propuesta:** Gestionar los cambios del esquema mediante migraciones versionadas y ejecutadas de forma controlada. Mantener deshabilitada la sincronización automática del esquema en los entornos de ejecución.
- **Evidencia:** En `backend/src/app.module.ts` se establece `synchronize: false`. Además, la carpeta `database` contiene actualmente un archivo README, sin migraciones visibles en su estructura.
- **Pendiente:** Definir la organización, creación, ejecución y reversión de las migraciones, así como el procedimiento para preparar datos iniciales de desarrollo.
- **Consecuencias:** Los cambios estructurales de la base de datos deberán documentarse, revisarse y probarse antes de incorporarse a los diferentes entornos.

## ADR-010 — SonarQube como control complementario de calidad

- **Estado:** Workflow de análisis configurado para el backend NestJS; ejecución y resultados pendientes de verificación.
- **Contexto:** El proyecto requiere mecanismos automatizados que permitan evaluar la calidad del código y complementar las pruebas y revisiones realizadas durante el desarrollo.
- **Decisión:** Integrar SonarQube Cloud mediante GitHub Actions para analizar el código fuente del backend.
- **Evidencia:** El archivo `.github/workflows/sonarqube.yml` define un proceso que instala las dependencias, compila el backend, ejecuta pruebas con cobertura y realiza el análisis mediante SonarQube.
- **Configuración:** El workflow utiliza el secreto `SONAR_TOKEN` y la variable `SONAR_PROJECT_KEY`. Está configurado para ejecutarse en eventos de push y pull request hacia las ramas `develop` y `main`.
- **Alcance:** La configuración revisada contempla el backend NestJS. No se ha identificado en este workflow un análisis equivalente para el frontend.
- **Pendiente:** Actualizar `docs/SONARQUBE.md`, cuya descripción todavía hace referencia a ASP.NET Core y SonarScanner for .NET. También debe comprobarse la ejecución exitosa del análisis, la importación de cobertura y la configuración de las condiciones de calidad.
- **Consecuencias:** SonarQube complementa, pero no sustituye, las pruebas automatizadas, el análisis de seguridad y la revisión del código.

## ADR-011 — Despliegue y VPS

- **Estado:** Workflows de despliegue automatizado configurados; funcionamiento efectivo de los entornos pendiente de verificación.
- **Contexto:** VINTRA requiere mecanismos para desplegar la aplicación en ambientes separados, permitiendo diferenciar las versiones destinadas a pruebas y las destinadas a producción.
- **Decisión:** Utilizar GitHub Actions, conexión SSH y Docker Compose para automatizar los procesos de despliegue en el servidor VPS.
- **Evidencia:** El archivo `.github/workflows/staging-deploy.yml` define el despliegue asociado a la rama `develop`, mientras que `.github/workflows/production-deploy.yml` define el proceso asociado a la rama `main`.
- **Procedimiento:** Ambos workflows establecen una conexión SSH al servidor, actualizan el repositorio con los cambios de la rama correspondiente y ejecutan Docker Compose para construir y levantar los servicios.
- **Infraestructura:** El archivo `docker-compose.yml` define los servicios PostgreSQL, backend y frontend. El backend y el frontend cuentan con sus respectivos Dockerfiles.
- **Pendiente:** Verificar las ejecuciones de los workflows, la disponibilidad de los servicios en el VPS, la configuración de dominios y certificados TLS, la gestión de variables de entorno, los respaldos y los procedimientos de recuperación.
- **Consecuencias:** La automatización permite mantener procesos separados para staging y producción. Sin embargo, la existencia de los workflows no demuestra por sí sola que los dos entornos estén operativos.

## Insumo recibido del equipo de Base de Datos

El diccionario compartido propone tablas concretas para cuentas, perfiles, sesiones, restablecimiento, auditoría, vehículos, cuadrillas, rutas, barrios, horarios, asignaciones y posiciones GPS. Se usa como referencia para diseñar la integración del backend; el equipo de BD conserva la responsabilidad del modelo físico.

Antes de tratarlo como contrato definitivo, coordinar estas diferencias con BD/producto: el catálogo de perfiles incluye conductor frente al alcance administrativo de #70; la restricción microruta-fecha puede impedir el segundo viaje; asignación no enlaza la programación semanal y complica verificar conflictos de horario; el seguimiento GPS requiere decisión de alcance; y la relación obligatoria cuenta-datos personales debe quedar garantizada transaccionalmente o ajustarse en el diseño.

La configuración actual del backend utiliza TypeORM como herramienta de persistencia, integrada mediante `@nestjs/typeorm` y el controlador `pg`. Esta implementación está evidenciada en `backend/package.json` y `backend/src/app.module.ts`. La formalización de esta elección como decisión arquitectónica del equipo permanece sujeta a aprobación. El diccionario de Base de Datos define las entidades y tipos de PostgreSQL, pero no determina por sí mismo la herramienta ORM utilizada por el backend.

## Registro de asuntos abiertos

| Asunto | Resolución requerida | Estado |
|---|---|---|
| Alcance, actores y vocabulario | Validar historias de usuario y responsabilidades de los actores. | Pendiente |
| Arquitectura modular | Formalizar la aprobación de la organización modular del backend. | Por confirmar |
| ORM y persistencia | Formalizar la decisión de utilizar TypeORM, actualmente implementado. | Por confirmar |
| Autenticación y permisos | Definir mecanismo de autenticación, sesiones y matriz de permisos. | Pendiente |
| Modelo y reglas de dominio | Consolidar el modelo físico y las reglas de integridad con el equipo de Base de Datos. | Pendiente |
| GIS y seguimiento | Determinar la necesidad de PostGIS, GPS y funcionalidades geográficas. | Pendiente |
| Migraciones | Definir e implementar el mecanismo de migraciones versionadas. | Pendiente |
| CI backend y frontend | Verificar ejecuciones exitosas de los workflows y sus resultados. | Configurado, por verificar |
| SonarQube | Verificar análisis, cobertura y condiciones de calidad. | Configurado, por verificar |
| Despliegue en VPS | Comprobar funcionamiento de staging y producción. | Configurado, por verificar |

## Fuentes

PR #47/#49/#50; issues #53/#54/#58/#63–#71/#90/#91; `CONTRIBUTING.md`, `docs/SONARQUBE.md`, `docs/infraestructura/VPS.md` y tablero Trello. Actualizar estado de cada ADR al quedar registrada la aprobación, no por aparición en un documento o tarjeta.
