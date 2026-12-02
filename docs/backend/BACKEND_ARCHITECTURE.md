# Arquitectura del backend de VINTRA

## 1. Estado y alcance

Este documento describe la arquitectura y configuración del backend de VINTRA a partir de la estructura y los archivos de código revisados en la rama actual.

El backend utiliza NestJS con TypeScript, PostgreSQL y TypeORM. La aplicación integra varios módulos funcionales y un módulo de rutas con operaciones de creación y consulta de macrorutas, microrutas y barrios, además de la asociación ordenada de barrios.

**Importante:** la presencia de handlers funcionales en rutas no significa que todos los dominios estén implementados. Los módulos de asignaciones, horarios, auditoría avanzada y otros siguen sujetos a sus respectivos issues y estados de implementación.

La documentación distingue entre:

- **Implementado:** elementos identificados en el código revisado.
- **Propuesto:** arquitectura o funcionalidades planteadas para el MVP.
- **Pendiente:** decisiones, aprobaciones o desarrollos que todavía deben completarse.

El estado descrito corresponde a la rama revisada y no constituye una confirmación de que todos los cambios estén integrados en `develop` o aprobados por el equipo.

## 2. Stack tecnológico

| Componente | Tecnología | Estado |
|---|---|---|
| Lenguaje backend | TypeScript | Implementado |
| Entorno de ejecución | Node.js | Configurado |
| Framework | NestJS | Implementado |
| Base de datos | PostgreSQL | Configurada |
| ORM | TypeORM | Implementado |
| Controlador PostgreSQL | `pg` | Configurado como dependencia |
| API | REST sobre HTTP | Operaciones implementadas por módulo según el código y el contrato OpenAPI v1 |
| Contenedores | Docker y Docker Compose | Configurados |

La utilización de TypeORM y PostgreSQL está presente en el código. Su aprobación formal debe contrastarse con las decisiones del equipo y las dependencias de la tarjeta.

## 3. Arquitectura general

El backend utiliza una arquitectura modular basada en NestJS. La aplicación principal integra los módulos y centraliza la configuración.

Los componentes identificados son:

- Aplicación principal (`AppModule`).
- Controlador y servicio de aplicación.
- Módulo de salud (`health`).
- Módulo de rutas (`rutas`).
- Configuración de persistencia mediante TypeORM.

La organización busca mantener separadas las responsabilidades de cada dominio y facilitar la incorporación progresiva de nuevas funcionalidades.

### 3.1. Vista general

```mermaid
flowchart TD
    A[Aplicación NestJS] --> B[AppModule]
    B --> C[Health]
    B --> D[RutasModule]
    B --> E[Configuración TypeORM]
    C --> F[HealthController]
    D --> G[Macrorutas]
    D --> H[Microrutas]
    D --> I[Barrios]
    E --> J[(PostgreSQL)]
    G --> J
    H --> J
    I --> J
```

El diagrama representa la estructura identificada en el código, no una descripción de todas las funcionalidades de negocio terminadas.

## 4. Módulos identificados

### 4.1. Aplicación principal

La aplicación se encuentra organizada mediante los archivos:

- `backend/src/app.module.ts`
- `backend/src/app.controller.ts`
- `backend/src/app.service.ts`
- `backend/src/main.ts`

`AppModule` integra la configuración general y los módulos registrados en la aplicación.

### 4.2. Módulo de salud

El módulo de salud cuenta con:

- `health.controller.ts`
- `health.controller.spec.ts`

Se identifican dos comprobaciones:

- `GET /health`: comprueba la disponibilidad del servicio.
- `GET /health/db`: comprueba la conexión con la base de datos.

Estos endpoints permiten realizar verificaciones básicas del backend y su dependencia de persistencia.

### 4.3. Módulo de rutas

El módulo se encuentra en:

`backend/src/rutas/`

Su organización comprende tres submódulos:

| Submódulo | Controlador | Servicio | Entidades |
|---|---|---|---|
| Macrorutas | MacrorutasController | MacrorutasService | Macroruta |
| Microrutas | MicrorutasController | MicrorutasService | Microruta, MicrorutaBarrio |
| Barrios | BarriosController | BarriosService | Barrio |

El archivo `rutas.module.ts` registra las cuatro entidades mediante `TypeOrmModule.forFeature()` y registra los tres controladores y sus respectivos servicios.

También exporta los tres servicios para permitir su utilización desde otros módulos.

La estructura de carpetas incluye DTO y entidades para cada componente.

**Alcance implementado:** los controladores y servicios de rutas implementan creación y consulta de macrorutas y microrutas, consulta de barrios y consulta/reemplazo de las asociaciones ordenadas de barrios. El detalle de rutas y roles está en `backend/src/rutas/README.md` y `docs/openapi.yaml`. Las decisiones adicionales de mapa o seguimiento operativo deben tratarse por separado.

### 4.4. Módulos ya registrados en `AppModule`

Además de salud y rutas, el estado actual registrado en
`backend/src/app.module.ts` incluye:

- `auth`: autenticación y autorización.
- `users`: cuentas y operaciones de usuario.
- `profiles`: perfiles.
- `cuadrillas`: gestión de cuadrillas.
- `personal`: conductores e integrantes de cuadrilla.
- `vehiculos`: tipos y vehículos.
- `seguimiento`: posiciones y seguimiento operativo.

Los módulos de asignaciones, órdenes de trabajo, auditoría avanzada,
reportes e indicadores y notificaciones permanecen pendientes o requieren
validación funcional adicional.

## 5. Persistencia y modelo de datos

La conexión con PostgreSQL se configura mediante TypeORM en `AppModule`.

La configuración revisada contempla:

- Tipo de base de datos PostgreSQL.
- Lectura de variables de entorno.
- Carga automática de entidades.
- `synchronize: false`.

La opción `synchronize: false` evita que TypeORM sincronice automáticamente el esquema de la base de datos.

### 5.1. Entidades registradas en el módulo de rutas

| Entidad | Tabla declarada |
|---|---|
| Macroruta | `macroroute` |
| Microruta | `microroute` |
| Barrio | `btura_neighborhood` |
| MicrorutaBarrio | `microroute_neighborhood` |

Las relaciones declaradas son:

- Una macroruta puede relacionarse con varias microrutas.
- Una microruta se relaciona con una macroruta.
- `MicrorutaBarrio` relaciona microrutas y barrios.
- La entidad de asociación contiene el atributo `order_visit`.

Estas correspondencias describen el mapeo TypeORM identificado en el código. No confirman que las tablas físicas estén creadas ni que el modelo haya sido aprobado definitivamente.

### 5.2. Estado del modelo de datos

El modelo asociado al módulo de rutas es provisional y debe contrastarse con el diseño de base de datos aprobado.

La PR #115 permanece como referencia de una propuesta pendiente de aprobación y cambios. Por tanto, no debe documentarse como esquema definitivo.

También permanecen pendientes:

- Confirmar que el mapeo TypeORM y las restricciones declaradas coincidan con las migraciones vigentes.
- Verificar el procedimiento autorizado para aplicar, revertir y comprobar las migraciones versionadas.
- PostGIS ya está configurado en la imagen de base de datos y las entidades de rutas declaran geometrías con SRID 4326; decisiones adicionales de mapa, proveedor o seguimiento se mantienen fuera de ese hecho técnico y se revisan en #91.
- Implementar y validar las operaciones de horarios según OpenAPI; las migraciones ya incluyen `microroute_schedule`. El esquema de turnos laborales del personal debe tratarse como una decisión distinta.

## 6. Configuración y variables de entorno

La configuración general utiliza `ConfigModule` y variables de entorno.

Entre las variables identificadas en `.env.example` se encuentran:

| Variable | Propósito |
|---|---|
| `POSTGRES_DB` | Nombre de la base de datos |
| `POSTGRES_USER` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL |
| `POSTGRES_PORT` | Puerto publicado de PostgreSQL |
| `DB_HOST` | Host de conexión utilizado por el backend |
| `DB_PORT` | Puerto de conexión del backend |
| `PORT` | Puerto de escucha de la API |
| `CORS_ORIGIN` | Origen permitido para CORS |
| `VITE_API_URL` | URL de API utilizada por el frontend |

Los valores deben configurarse según el entorno de ejecución. No deben publicarse credenciales reales ni utilizarse valores de desarrollo como secretos de producción.

## 7. Pruebas del backend

Se identificaron pruebas unitarias para:

- Controlador principal.
- Configuración del módulo principal.
- Controlador de salud.
- Configuración de inicio de la aplicación.
- Módulo de rutas.

También existe una configuración de pruebas E2E en `backend/test/jest-e2e.json` y un archivo de pruebas E2E para los endpoints de la aplicación.

La existencia de estos archivos no demuestra que las pruebas se hayan ejecutado correctamente. Los resultados deben registrarse únicamente después de ejecutarlas.

Los comandos, requisitos de PostgreSQL y procedimientos de validación se describen en `GUIA_DE_PRUEBAS.md`.

## 8. Desarrollo y despliegue

El backend dispone de scripts para:

- Instalar dependencias.
- Ejecutar en modo desarrollo.
- Compilar.
- Ejecutar pruebas unitarias.
- Ejecutar pruebas E2E.
- Ejecutar análisis de cobertura.
- Ejecutar lint.

Docker y Docker Compose proporcionan una configuración de servicios para el entorno del proyecto.

La configuración de CI y despliegue se documenta en los workflows de `.github/workflows`. La presencia de estos archivos no acredita por sí sola que los pipelines hayan finalizado exitosamente ni que los despliegues estén operativos.

Antes de un despliegue productivo se deben validar las variables de entorno, migraciones, respaldos, permisos y procedimiento de reversión.

## 9. Decisiones y pendientes

| Tema | Estado |
|---|---|
| NestJS | Utilizado en la implementación revisada |
| PostgreSQL | Configurado |
| TypeORM | Utilizado en la implementación revisada |
| Estructura modular | Implementada inicialmente |
| Módulo de rutas | Controladores y servicios de rutas implementados; ver endpoints y estado runtime en OpenAPI |
| Operaciones de rutas | Creación/consulta de rutas y asociaciones de barrios implementadas; capacidades de mapa y otros dominios tienen estado propio |
| Autenticación y autorización | Módulos básicos registrados; credenciales, sesiones y endurecimiento pendientes |
| Modelo físico definitivo | Pendiente |
| Migraciones SQL | Hay 37 archivos versionados; verificar su aplicación y procedimiento por entorno |
| Contrato API común | Aprobado como v1.0.0 en `docs/openapi.yaml` y `docs/API_SPECIFICATION.md` mediante PR #151; handlers pendientes se identifican por operación |
| Geometrías PostGIS | Usadas en el esquema y mapeadas en rutas con SRID 4326; alcance adicional de mapa/seguimiento sigue sujeto a #91 |
| Pruebas ejecutadas | Requieren evidencia de ejecución |
| Despliegue operativo | Requiere validación |

Las decisiones deben mantenerse alineadas con `ARCHITECTURE_DECISIONS.md` y `SECURITY_DESIGN.md`.

## 10. Referencias

- `../../README.md`: descripción general del proyecto.
- `../../backend/README.md`: preparación y ejecución básica del backend.
- `../API_SPECIFICATION.md`: contrato común canónico de API v1, junto con `../openapi.yaml`.
- `../ARCHITECTURE_DECISIONS.md`: registro de decisiones arquitectónicas.
- `../SECURITY_DESIGN.md`: diseño de seguridad.
- `DATABASE_MAPPING.md`: correspondencia de entidades y tablas identificadas.
- `GUIA_DE_PRUEBAS.md`: procedimientos de pruebas.
- `instrucciones.md`: preparación y arranque del backend.
- `../../backend/src/rutas/README.md`: documentación interna del módulo de rutas.
- `../DATABASE_DESIGN.md`: propuesta de diseño de base de datos, pendiente de aprobación.

## 11. Fuentes y límites de la revisión

Esta documentación se elaboró contrastando los archivos de código y configuración de la rama revisada, entre ellos:

- `backend/src/app.module.ts`
- `backend/src/main.ts`
- `backend/src/health.controller.ts`
- `backend/src/rutas/rutas.module.ts`
- Las entidades, controladores y servicios del módulo de rutas.
- `backend/src/rutas/README.md`
- `backend/package.json`
- `.env.example`
- `docker-compose.yml`

La documentación no declara como aprobadas las propuestas pendientes ni atribuye resultados de pruebas, integración o despliegue que no hayan sido verificados.

**Estado:** documentación de arquitectura alineada con la estructura identificada en la rama revisada. Su aprobación final corresponde al equipo del proyecto.
