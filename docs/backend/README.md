# Backend de VINTRA — Documentación técnica

**Estado:** Documentación técnica en actualización
**Proyecto:** VINTRA
**Stack:** Node.js · TypeScript · NestJS · PostgreSQL · TypeORM

---

## 1. Objetivo

Este documento presenta una descripción general del backend de VINTRA, su estructura actual, las tecnologías utilizadas y el estado de sus componentes.

Su propósito es servir como referencia para el desarrollo, las pruebas y la integración con el frontend, diferenciando las funcionalidades existentes de aquellas que todavía se encuentran en planificación o pendientes de implementación.

La documentación se complementa con los documentos técnicos ubicados en esta carpeta y con las decisiones que apruebe el equipo.

## 2. Stack tecnológico y requisitos

| Componente | Tecnología |
| --- | --- |
| Lenguaje | TypeScript |
| Entorno de ejecución | Node.js |
| Framework backend | NestJS |
| Base de datos | PostgreSQL |
| ORM | TypeORM |
| Comunicación | API REST sobre HTTP |
| Contenedores | Docker y Docker Compose |
| Pruebas | Jest |

### Requisitos generales

- Node.js y npm.
- PostgreSQL 16 para el entorno de persistencia.
- Docker y Docker Compose para ejecutar los servicios mediante contenedores.
- Variables de entorno para configurar la conexión a la base de datos y los servicios.

El backend utiliza Node.js 24 en su configuración de contenedor y en el flujo de integración continua. Se recomienda utilizar esa versión para mantener la compatibilidad con dichos entornos.

## 3. Arquitectura y estructura actual

El backend utiliza NestJS y organiza sus componentes mediante módulos. Esta estructura permite separar controladores, servicios, entidades y DTO según las responsabilidades de cada funcionalidad.

### 3.1. Componentes identificados en el código

| Componente | Ubicación | Estado |
| --- | --- | --- |
| Aplicación principal | `backend/src/app.module.ts` | Configurado |
| Controlador principal | `backend/src/app.controller.ts` | Presente |
| Servicio principal | `backend/src/app.service.ts` | Presente |
| Salud del servicio | `backend/src/health.controller.ts` | Implementado |
| Módulo de rutas | `backend/src/rutas/` | Andamiaje inicial |
| Macrorutas | `backend/src/rutas/macrorutas/` | Estructura inicial |
| Microrrutas | `backend/src/rutas/microrutas/` | Estructura inicial |
| Barrios | `backend/src/rutas/barrios/` | Estructura inicial |

### 3.2. Módulo de rutas

El módulo de rutas contiene inicialmente los siguientes componentes:

- **Macrorutas:** entidad, servicio, controlador y DTO para la estructura de macrorutas.
- **Microrrutas:** entidad, servicio, controlador y DTO para la estructura de microrrutas.
- **Barrios:** entidad, servicio, controlador y DTO para la estructura de barrios.
- **Relación microrruta-barrio:** entidad que representa la asociación entre microrrutas y barrios.

El módulo registra estas entidades mediante TypeORM y organiza sus controladores y servicios.

**Importante:** este módulo constituye un andamiaje inicial. No se deben considerar implementadas las operaciones funcionales de creación, consulta ni asociación geográfica. Su alcance y limitaciones se describen en `backend/src/rutas/README.md`.

### 3.3. Componentes funcionales pendientes

Los siguientes dominios corresponden a necesidades del sistema, pero no se identificaron como módulos dentro de la estructura `backend/src` revisada:

| Dominio | Responsabilidad prevista | Estado |
| --- | --- | --- |
| Autenticación y usuarios | Identidad, inicio de sesión y permisos | Pendiente |
| Vehículos | Información y administración de vehículos | Pendiente |
| Personal y cuadrillas | Gestión de personal y asignaciones | Pendiente |
| Recorridos | Registro de la ejecución operativa | Pendiente |
| Tracking | Registro y consulta de posiciones | Pendiente |
| Reportes | Registro y consulta de novedades | Pendiente |
| Indicadores | Consolidación de métricas operativas | Pendiente |
| Notificaciones | Comunicación de novedades | Pendiente |

La inclusión de estos dominios en la documentación no significa que sus módulos o endpoints estén implementados.

## 4. Persistencia y acceso a datos

El backend utiliza PostgreSQL como motor de base de datos y TypeORM para la integración entre las entidades de TypeScript y la persistencia relacional.

La configuración de TypeORM se encuentra en `backend/src/app.module.ts`.

Entre sus características identificadas se encuentran:

- Configuración de conexión mediante variables de entorno.
- Registro automático de las entidades mediante `autoLoadEntities`.
- Registro de entidades del módulo de rutas mediante `TypeOrmModule.forFeature`.
- `synchronize: false`, por lo que TypeORM no debe utilizarse para modificar automáticamente el esquema de la base de datos.

El mapeo de las entidades identificadas en el código se encuentra en `DATABASE_MAPPING.md`.

El diseño físico de la base de datos y las decisiones pendientes deben contrastarse con el estado de aprobación de PR #115. La existencia de entidades en el código no demuestra por sí sola que las tablas correspondientes estén creadas en PostgreSQL.

## 5. Contratos de la API REST

La especificación general de la API se encuentra en `../API_SPECIFICATION.md`.

Los contratos detallados por módulo y recurso se deben documentar conforme al alcance del ticket #118 y a los controladores que se implementen en el backend.

Actualmente se identifica el controlador de salud del servicio, con las rutas de comprobación documentadas en la guía de pruebas.

No se deben presentar como endpoints implementados las rutas propuestas para usuarios, vehículos, recorridos, tracking, reportes o indicadores mientras no exista evidencia en los controladores correspondientes.

Los contratos deben especificar, cuando estén definidos:

- Método HTTP y ruta.
- Parámetros de entrada.
- Estructura de solicitud y respuesta.
- Códigos de estado HTTP.
- Requisitos de autenticación y autorización.
- Validaciones y manejo de errores.

## 6. Reglas de negocio

Las reglas de negocio deben documentarse conforme a las decisiones aprobadas por el equipo y a los requisitos funcionales del proyecto.

Entre los aspectos que requieren definición o implementación se encuentran:

- Asignación de vehículos y cuadrillas.
- Programación y ejecución de recorridos.
- Reglas sobre la cantidad de recorridos por vehículo.
- Gestión de novedades e incidencias.
- Registro y vigencia de posiciones geográficas.
- Cálculo de indicadores operativos.

Las reglas específicas que todavía no estén aprobadas deben mantenerse como pendientes y no presentarse como comportamientos actuales del sistema.

## 7. Seguridad y validación

La seguridad del backend debe contemplar validación de datos, protección de credenciales, control de acceso y manejo seguro de errores.

El diseño de seguridad se encuentra documentado en `../SECURITY_DESIGN.md`.

Las decisiones sobre autenticación, roles, permisos y mecanismos de protección deben ajustarse a los acuerdos del equipo y a la implementación que se realice.

No se deben incluir contraseñas reales, tokens ni secretos en los archivos versionados del repositorio.

## 8. Instalación, ejecución y pruebas

La preparación del entorno, las variables de configuración y los comandos de inicio se encuentran en `instrucciones.md`.

Los procedimientos de pruebas unitarias, integración, compilación y validación se encuentran en `GUIA_DE_PRUEBAS.md`.

Los comandos deben ejecutarse desde las ubicaciones indicadas en esos documentos. La ejecución satisfactoria de un comando debe verificarse en el entorno correspondiente antes de registrar una prueba como exitosa.

## 9. Documentación relacionada

| Documento | Descripción |
| --- | --- |
| `BACKEND_ARCHITECTURE.md` | Arquitectura general y estructura del backend. |
| `DATABASE_MAPPING.md` | Mapeo de entidades y tablas previstas. |
| `GUIA_DE_PRUEBAS.md` | Procedimientos y comandos de pruebas. |
| `instrucciones.md` | Preparación y ejecución del backend desde cero. |
| `../API_SPECIFICATION.md` | Especificación general de la API. |
| `../ARCHITECTURE_DECISIONS.md` | Registro de decisiones de arquitectura. |
| `../SECURITY_DESIGN.md` | Diseño y criterios de seguridad. |
| `../../backend/README.md` | Información de ejecución del proyecto backend. |

## 10. Pendientes de documentación y desarrollo

- [ ] Completar las operaciones funcionales del módulo de rutas según los requisitos correspondientes.
- [ ] Confirmar las decisiones pendientes sobre el modelo de datos.
- [ ] Documentar los contratos definitivos de los endpoints conforme a su implementación.
- [ ] Definir e implementar los módulos funcionales pendientes.
- [ ] Alinear las reglas de negocio con las decisiones aprobadas.
- [ ] Verificar los comandos de preparación, ejecución y pruebas en un entorno limpio.
- [ ] Mantener actualizados los enlaces y referencias entre documentos.

---

**Estado actual:** el backend cuenta con una estructura NestJS, configuración de persistencia y un andamiaje inicial para el módulo de rutas. Los demás dominios descritos como pendientes requieren desarrollo, validación o aprobación antes de considerarse funcionalidades disponibles.
