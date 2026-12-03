# Módulo Personal

Módulo del personal operativo de VINTRA: conductores y miembros de cuadrilla.
Estructura inicial en la tarjeta #127 y CRUD en la tarjeta #76 (VIN-024).

**Estado:** CRUD de conductores y miembros de cuadrilla, más consulta y
reemplazo por rango de la disponibilidad laboral de ambos perfiles.

## Estructura

```text
personal/
├── dto/
│   ├── driver-availability.dto.ts
│   ├── crew-member-availability.dto.ts
│   ├── create-crew-member.dto.ts
│   ├── create-driver.dto.ts
│   ├── list-crew-members-query.dto.ts
│   ├── list-drivers-query.dto.ts
│   ├── update-crew-member.dto.ts
│   └── update-driver.dto.ts
├── entities/
│   ├── crew-member.entity.ts
│   ├── crew-member-availability.entity.ts
│   ├── driver-availability.entity.ts
│   └── driver.entity.ts
├── database-errors.ts
├── driver-availability.controller.ts
├── driver-availability.service.ts
├── crew-member-availability.controller.ts
├── crew-member-availability.service.ts
├── personal.controller.spec.ts
├── personal.controller.ts
├── personal.module.spec.ts
├── personal.module.ts
└── personal.service.ts
```

## Dependencias entre módulos

```mermaid
flowchart LR
    AppModule --> PersonalModule
    AppModule --> CuadrillasModule
    CuadrillasModule --> PersonalModule
    PersonalModule --> Driver
    PersonalModule --> CrewMember
```

| Módulo | Relación | Detalle |
| --- | --- | --- |
| `AppModule` | Importa `PersonalModule` | Registro del módulo en la aplicación. |
| `CuadrillasModule` | Importa `PersonalModule` | Cuadrillas depende del personal operativo. |
| `PersonalModule` | Exporta `PersonalService` y `TypeOrmModule` | Permite que Cuadrillas reutilice el servicio y los repositorios. |

## Endpoints

Las rutas CRUD usan el prefijo `/personal`; las de disponibilidad usan
`/api/v1/drivers/:driverId/availability` y
`/api/v1/crew-members/:crewMemberId/availability`. Las respuestas devuelven
campos en `camelCase`.

| Método | Ruta | Descripción | Respuestas |
| --- | --- | --- | --- |
| `POST` | `/personal/drivers` | Registra un conductor | `201`, `400` |
| `GET` | `/personal/drivers` | Lista conductores (filtros `isActive` y `crewId`) | `200`, `400` |
| `GET` | `/personal/drivers/:id` | Consulta un conductor | `200`, `400`, `404` |
| `PATCH` | `/personal/drivers/:id` | Actualiza cuadrilla, fechas o estado | `200`, `400`, `404` |
| `DELETE` | `/personal/drivers/:id` | Baja lógica del conductor | `200`, `400`, `404` |
| `POST` | `/personal/crew-members` | Registra un miembro de cuadrilla | `201`, `400` |
| `GET` | `/personal/crew-members` | Lista miembros (filtros `isActive` y `crewId`) | `200`, `400` |
| `GET` | `/personal/crew-members/:id` | Consulta un miembro | `200`, `400`, `404` |
| `PATCH` | `/personal/crew-members/:id` | Actualiza nombre, cuadrilla o estado | `200`, `400`, `404` |
| `DELETE` | `/personal/crew-members/:id` | Baja lógica del miembro | `200`, `400`, `404` |
| `GET` | `/api/v1/drivers/:driverId/availability` | Consulta ventanas que se cruzan con el rango solicitado | `200`, `400`, `404` |
| `PUT` | `/api/v1/drivers/:driverId/availability` | Reemplaza ventanas dentro del rango y conserva los tramos externos | `200`, `400`, `404`, `409` |
| `GET` | `/api/v1/crew-members/:crewMemberId/availability` | Consulta ventanas que se cruzan con el rango solicitado | `200`, `400`, `404` |
| `PUT` | `/api/v1/crew-members/:crewMemberId/availability` | Reemplaza ventanas dentro del rango y conserva los tramos externos | `200`, `400`, `404`, `409` |

## Reglas del CRUD

| Tema | Comportamiento |
| --- | --- |
| Baja | `DELETE` pone `is_active` en `false` y devuelve el registro. No hay borrado físico, porque las claves foráneas usan `ON DELETE CASCADE`. |
| Restaurar | `PATCH` con `{ "isActive": true }`. |
| Listados | Solo registros activos por defecto; `?isActive=false` devuelve los inactivos. Orden estable por `created_at` e `id`. Las colecciones v1 no tienen paginación. |
| Validación | Se rechazan propiedades desconocidas en el cuerpo y en los filtros. Los identificadores deben ser UUID y las fechas ISO 8601 con zona horaria. Solo `crewId` y `endedAt` admiten `null`; en el resto de campos se rechaza. `fullName` admite hasta 120 caracteres y se recortan los espacios. |
| Fechas del conductor | `endedAt` no puede ser anterior a `startedAt`. |
| Errores | Id inexistente: `404`. Cuadrilla o cuenta de usuario inexistente (clave foránea) y fechas inválidas: `400`. El filtro global devuelve el envelope v1 definido en `docs/openapi.yaml` e incluye `X-Request-Id`. |
| Seguridad | El guard global requiere Bearer JWT. La disponibilidad requiere rol `ADMIN` u `OP`; el estado de autorización de las rutas CRUD se mantiene como se describe en OpenAPI. |

## Contrato de entrada

Todos los campos de las solicitudes se validan con `class-validator`. Se
rechaza cualquier propiedad que no figure en las tablas.

### Crear conductor

| Campo | Tipo | Obligatorio | Regla |
| --- | --- | --- | --- |
| `userAccountId` | `string` | Sí | UUID de la cuenta de usuario. |
| `crewId` | `string` | No | UUID de la cuadrilla. Si se omite o se envía `null`, el conductor queda sin cuadrilla. |
| `startedAt` | `string` | No | Fecha ISO 8601 con zona horaria. Si se omite, la base de datos usa la fecha actual. No admite `null`. |

### Actualizar conductor

Todos los campos son opcionales: omitir uno lo deja sin cambios. No se puede
cambiar la cuenta de usuario. Solo `crewId` y `endedAt` admiten `null`.

| Campo | Tipo | Regla |
| --- | --- | --- |
| `crewId` | `string` o `null` | UUID de la cuadrilla. `null` quita al conductor de su cuadrilla. |
| `startedAt` | `string` | Fecha ISO 8601 con zona horaria. No admite `null`. |
| `endedAt` | `string` o `null` | Fecha ISO 8601 con zona horaria, no anterior a `startedAt`. `null` limpia el valor. |
| `isActive` | `boolean` | `false` da de baja y `true` restaura. No admite `null`. |

### Crear miembro de cuadrilla

| Campo | Tipo | Obligatorio | Regla |
| --- | --- | --- | --- |
| `fullName` | `string` | Sí | No vacío, hasta 120 caracteres. Se recortan los espacios. |
| `crewId` | `string` | No | UUID de la cuadrilla. |

### Actualizar miembro de cuadrilla

Todos los campos son opcionales: omitir uno lo deja sin cambios. Solo `crewId`
admite `null`.

| Campo | Tipo | Regla |
| --- | --- | --- |
| `fullName` | `string` | No vacío, hasta 120 caracteres. Se recortan los espacios. No admite `null`. |
| `crewId` | `string` o `null` | UUID de la cuadrilla. `null` saca al miembro de su cuadrilla. |
| `isActive` | `boolean` | `false` da de baja y `true` restaura. No admite `null`. |

### Formato de fechas

Las fechas (`startedAt` y `endedAt`) deben ser ISO 8601 completas con zona
horaria: `AAAA-MM-DDTHH:MM:SS`, fracción de segundo opcional y `Z` o desfase
`±HH:MM`. El servidor las convierte a UTC.

| Se acepta | Se rechaza |
| --- | --- |
| `2026-11-19T08:00:00Z` | `2026-11-19` (solo la fecha) |
| `2026-11-19T03:00:00-05:00` | `2026-11-19T08:00:00` (sin zona horaria) |
| `2026-11-19T08:00:00+00:00` | `2026-11-19T08:00:00+0500` (desfase sin dos puntos) |
| `2026-11-19T08:00:00.123Z` | `2026-W47-5` (fecha por semana) |
| `2028-02-29T23:59:59Z` | `2026-02-30T08:00:00Z` (día inexistente) |

### Filtros de los listados

Aplican a `GET /personal/drivers` y a `GET /personal/crew-members`.

| Parámetro | Tipo | Regla |
| --- | --- | --- |
| `isActive` | `true` o `false` | Sin este parámetro solo se listan los activos. |
| `crewId` | UUID | Devuelve solo el personal de esa cuadrilla. |

## Ejemplos

Los valores son ilustrativos.

### Ejemplo: registrar un conductor

```http
POST /personal/drivers
Content-Type: application/json
```

```json
{
  "userAccountId": "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  "crewId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d"
}
```

Respuesta `201`:

```json
{
  "id": "c0a80101-7b2e-4d5f-9a3c-2b1d4e6f8a90",
  "userAccountId": "3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  "crewId": "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
  "startedAt": "2026-11-19T14:30:00.000Z",
  "endedAt": null,
  "isActive": true,
  "createdAt": "2026-11-19T14:30:00.000Z",
  "updatedAt": "2026-11-19T14:30:00.000Z"
}
```

### Ejemplo: quitar la cuadrilla y dar de baja

```http
PATCH /personal/drivers/c0a80101-7b2e-4d5f-9a3c-2b1d4e6f8a90
Content-Type: application/json
```

```json
{
  "crewId": null
}
```

```http
DELETE /personal/drivers/c0a80101-7b2e-4d5f-9a3c-2b1d4e6f8a90
```

### Ejemplo: respuestas de error

Cuerpo inválido (`400`):

```json
{
  "message": ["userAccountId must be a UUID"],
  "error": "Bad Request",
  "statusCode": 400
}
```

Recurso inexistente (`404`):

```json
{
  "message": "El conductor no existe.",
  "error": "Not Found",
  "statusCode": 404
}
```

## Correspondencia con las tablas

| Entidad | Tabla | Migración de referencia |
| --- | --- | --- |
| `Driver` | `driver` | `016_create_driver.sql` |
| `CrewMember` | `crew_member` | `015_create_crew_member.sql` |
| `DriverAvailability` | `driver_availability` | `039_create_driver_availability.sql` |
| `CrewMemberAvailability` | `crew_member_availability` | `040_create_crew_member_availability.sql` |

Columnas de `driver`: `id`, `user_account_id`, `crew_id`, `started_at`,
`ended_at`, `is_active`, `created_at` y `updated_at`.

Columnas de `crew_member`: `id`, `crew_id`, `full_name`, `is_active`,
`created_at` y `updated_at`.

Columnas de `crew_member_availability`: `id`, `crew_member_id`, `start_at`,
`end_at`, `is_available`, `created_at` y `updated_at`.

`created_at` y `updated_at` los asigna la base de datos (valor por defecto
`now()` y trigger de `updated_at`), por lo que las entidades los declaran con
`insert: false` y `update: false`.

Las entidades de disponibilidad registran `created_at` y `updated_at` con los
decoradores de fecha de TypeORM; el trigger mantiene `updated_at` en cada
actualización.

Las ventanas de disponibilidad usan intervalos `[startAt, endAt)`, deben tener
duración positiva y no pueden solaparse para una misma persona. Al reemplazar
un rango se conservan las partes de ventanas que quedan fuera de él.

## Relaciones provisionales

Las relaciones están marcadas como `PROVISIONAL` en el código mientras el
esquema de la PR #115 no esté fusionado en `develop`.

| Relación | Tipo | Observación |
| --- | --- | --- |
| `Driver` → `Crew` | Muchos a uno, opcional | FK `crew_id`, con `ON DELETE CASCADE`. |
| `CrewMember` → `Crew` | Muchos a uno, opcional | FK `crew_id`, con `ON DELETE CASCADE`. |
| `Driver` → cuenta de usuario | Pendiente | `user_account_id` es una columna `uuid`; se declara como relación cuando exista la entidad del módulo Usuarios y Perfiles (#125). |

## Alcance

Incluye:

- CRUD de conductores y de miembros de cuadrilla con baja lógica.
- Validación de los DTO y traducción de errores de base de datos a `400`.
- Pruebas HTTP de los endpoints con repositorios en memoria.

No incluye (queda para PR posteriores de #76):

- Composición de cuadrillas con reglas (asignar y quitar personal).
- Turnos y disponibilidad.
- Autenticación y permisos.

## Verificación

Desde la carpeta `backend`:

```bash
npm run build
npm run lint
npm test -- --runInBand
```
