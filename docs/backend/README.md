# Backend — Documentación de la API y reglas de negocio de VINTRA

**Estado:** `Borrador`
**Responsable:** Célula Backend
**Proyecto:** VINTRA
**Stack:** Node.js · NestJS · PostgreSQL · TypeORM

---

## 1. Objetivo

Documentar la arquitectura del backend de VINTRA, las responsabilidades de sus módulos, las reglas de negocio y los contratos de la API REST. Esta documentación servirá como referencia para el desarrollo, las pruebas y la integración entre el frontend y el backend.

El objetivo es mantener una comunicación clara entre los componentes del sistema y establecer criterios comunes para el manejo de rutas, recorridos, vehículos, personal, seguimiento operativo, reportes e indicadores.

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

### Requisitos de ejecución

- Node.js 24.15 o superior y npm para ejecución local, en línea con la versión 24 usada en CI y Docker.
- PostgreSQL para persistencia de datos.
- Variables de entorno para configurar la conexión a la base de datos y el puerto de la API.
- Docker y Docker Compose para ejecutar los servicios en un entorno reproducible.

Las versiones de las dependencias quedan fijadas en [`backend/package-lock.json`](../../backend/package-lock.json). Instálalas con `npm ci` para reproducirlas.

## 3. Arquitectura y módulos

El backend se organiza por responsabilidades para facilitar el mantenimiento y permitir que cada componente evolucione de manera independiente.

### Módulos propuestos

| Módulo | Responsabilidad |
| --- | --- |
| Autenticación y usuarios | Identidad, inicio de sesión, permisos y acceso a recursos. |
| Vehículos | Consulta y administración de los vehículos disponibles. |
| Personal y cuadrillas | Gestión del personal, integrantes de cuadrillas y asignaciones. |
| Rutas y microrrutas | Administración de la planificación geográfica y operativa. |
| Recorridos | Registro de la ejecución de las operaciones de recolección. |
| Tracking | Recepción y consulta de posiciones y eventos de seguimiento. |
| Reportes | Consulta de novedades e incidencias operativas. |
| Indicadores | Consolidación de métricas para evaluar el cumplimiento de la operación. |
| Notificaciones | Comunicación de novedades relevantes a los usuarios correspondientes. |

Estos módulos representan la organización funcional propuesta. Su existencia e implementación deben verificarse en el código antes de considerarlos terminados.

## 4. Reglas de negocio

### 4.1. Rutas, microrrutas y recorridos

VINTRA debe distinguir entre la planificación de la operación y su ejecución.

- **Ruta:** agrupación operativa de zonas o sectores que deben atenderse.
- **Microrruta:** división de una ruta en una unidad más específica de trabajo.
- **Recorrido:** ejecución operativa realizada por un vehículo y su cuadrilla durante un periodo de trabajo.

Las asignaciones deben permitir identificar el vehículo, la cuadrilla, la microrruta y el periodo de ejecución correspondiente.

Un vehículo puede tener una cantidad de recorridos permitida según su capacidad y las condiciones operativas. Para VINTRA se contempla que los vehículos de siete yardas puedan realizar dos recorridos cuando la programación lo requiera, mientras que los vehículos convencionales normalmente realizan uno y, en casos autorizados, hasta dos.

La cantidad definitiva de recorridos debe validarse con las reglas operativas acordadas por el equipo.

### 4.2. Asignaciones y novedades de personal

- Las asignaciones deben registrar su vigencia para identificar quién estaba asignado en un momento determinado.
- Una ausencia puede requerir el reemplazo de un integrante de la cuadrilla.
- Si una cuadrilla no logra completar el trabajo asignado, puede ser necesario reasignar recursos o modificar la programación.
- Los cambios deben conservar un registro de la asignación original y de la modificación realizada.

### 4.3. Tracking

- Cada evento de seguimiento debe asociarse al vehículo o recurso correspondiente.
- Las posiciones deben incluir coordenadas y fecha y hora de captura.
- El sistema debe diferenciar entre la última posición conocida y una posición actualizada recientemente.
- Los datos inválidos o incompletos deben rechazarse o registrarse como errores de validación.

La frecuencia de actualización y los criterios de vigencia de las posiciones deben definirse durante la implementación.

### 4.4. Reportes e incidencias

Los reportes deben permitir registrar novedades relacionadas con la ejecución de las rutas, las microrrutas, los vehículos o el personal.

Cada reporte debe identificar, según corresponda, su autor, fecha, categoría, descripción, estado y recurso relacionado. Los cambios de estado deben respetar los permisos definidos para cada rol.

### 4.5. Indicadores

Los indicadores podrán utilizar información consolidada de rutas, recorridos, seguimiento y reportes.

Entre las métricas propuestas se encuentran:

- Cumplimiento de rutas y microrrutas programadas.
- Recorridos finalizados frente a recorridos planificados.
- Incidencias registradas por periodo o sector.
- Novedades operativas por vehículo o cuadrilla.
- Tiempo de ejecución de los recorridos cuando existan datos suficientes.

Las fórmulas, los filtros y los criterios de cálculo deben acordarse antes de implementar cada indicador.

## 5. Contrato API v1

El contrato canónico de la API está publicado en [OpenAPI v1.0.0](../openapi.yaml)
y sus reglas comunes, ejemplos y formato de error están en
[API_SPECIFICATION.md](../API_SPECIFICATION.md). Ambos documentos son
normativos para Backend y Frontend. Esta guía no define rutas, payloads ni
permisos alternativos.

`x-vintra-implementation-status` indica disponibilidad del handler; `pending`
sigue siendo un contrato vinculante que una PR posterior debe implementar.
Cada operación protegida declara su allowlist de roles con `x-vintra-roles`.
Los endpoints de salud permanecen fuera de `/api/v1`; las rutas de negocio usan
el prefijo global `/api/v1`.

Para ejecutar la prueba de punta a punta, usa el ejemplo de vehículo de la
especificación API y registra en el issue #66 la operación probada, el resultado
y cualquier ajuste pendiente. No marques el criterio de Frontend como cumplido
antes de que el equipo deje esa evidencia en el issue.

## 6. Integración con servicios y persistencia

### Base de datos

PostgreSQL será la base de datos relacional del sistema y TypeORM permitirá que el backend consulte y persista la información.

La API debe validar los datos antes de enviarlos a la base de datos y gestionar las relaciones entre los recursos de acuerdo con el modelo documentado en `base-de-datos/`.

Este documento describe el uso de la base de datos desde la API; la definición de tablas y relaciones se mantiene en la documentación específica de base de datos.

### Geolocalización

El módulo de tracking deberá recibir, validar y consultar las coordenadas de los vehículos. La visualización cartográfica y la integración con proveedores de mapas dependerán de los servicios seleccionados por el equipo.

### Notificaciones

Las notificaciones podrán utilizarse para comunicar incidencias, cambios de asignación y novedades operativas. El proveedor, los canales y los eventos que generan notificaciones están pendientes de definición.

## 7. Validación, errores y seguridad

La API v1 define validación, errores, Bearer JWT y roles por operación en
[OpenAPI](../openapi.yaml) y [API_SPECIFICATION.md](../API_SPECIFICATION.md).
Los errores de negocio usan el envelope común con `statusCode`, código estable,
`details` y `requestId`; el mismo identificador se devuelve en `X-Request-Id`.
Los health checks conservan sus respuestas de infraestructura. Las PR deben
implementar las respuestas y permisos publicados y no exponer secretos, SQL,
stack traces ni datos personales innecesarios.

El estado en OpenAPI distingue handlers existentes de operaciones pendientes;
no confirma por sí solo que una operación runtime ya cumpla todas las reglas del
contrato. Verifica la conformidad de roles, errores y payloads en la integración.

## 8. Instalación, ejecución y pruebas

### Instalación local

```bash
cd backend
npm ci
```

### Ejecución en desarrollo

```bash
CORS_ORIGIN=http://localhost:5173 npm run start:dev
```

### Compilación

```bash
npm run build
```

### Ejecución de pruebas

```bash
npm test
```

### Ejecución con Docker Compose

Desde la raíz del proyecto:

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```

Para detener los servicios:

```bash
docker compose down
```

Primero copia `.env.example` a `.env` en la raíz y prepara PostgreSQL según el [README raíz](../../README.md#ejecutar-la-prueba-de-conexión). Allí también se muestra el comando CORS equivalente para PowerShell. No se deben subir archivos `.env` con credenciales reales al repositorio.

## 9. Estado documental

- El contrato API v1.0.0 es normativo y está en `docs/openapi.yaml` y `docs/API_SPECIFICATION.md`.
- La confirmación de Frontend sigue pendiente: el equipo debe registrar en el issue #66 una operación probada, su resultado y los ajustes que queden.
- Los handlers marcados `pending`, las migraciones necesarias y la conformidad de permisos en operaciones ya existentes se completan en sus PR/tickets de implementación.
- Las reglas de negocio fuera del alcance contractual se mantienen en sus issues de dominio; esta guía no las convierte en decisiones aprobadas.

**Estado de esta guía:** documentación general del Backend. No sustituye el contrato API canónico.

---

**Estado actual:** Guía general de reglas y ejecución. El contrato API canónico está en `docs/openapi.yaml` y `docs/API_SPECIFICATION.md`; el estado runtime de cada operación se indica por separado.
