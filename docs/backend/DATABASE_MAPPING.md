# Mapeo de base de datos de VINTRA

## 1. Propósito

Este documento describe el mapeo entre las entidades TypeORM identificadas en el backend de VINTRA y las tablas PostgreSQL a las que hacen referencia.

El contenido se basa en la revisión del código fuente disponible en la rama actual del proyecto. Su objetivo es diferenciar las entidades declaradas en el backend de las estructuras propuestas por el equipo de Base de Datos.

Este documento no representa una aprobación del modelo físico ni confirma que todas las tablas y restricciones estén creadas en PostgreSQL.

## 2. Configuración de persistencia

El backend utiliza TypeORM mediante los paquetes `typeorm` y `@nestjs/typeorm`, junto con el controlador `pg` para PostgreSQL.

La configuración principal se encuentra en:

- `backend/src/app.module.ts`
- `backend/src/rutas/rutas.module.ts`
- `backend/package.json`

El módulo de rutas registra las siguientes entidades mediante `TypeOrmModule.forFeature()`:

- `Macroruta`
- `Microruta`
- `Barrio`
- `MicrorutaBarrio`

La configuración global utiliza `autoLoadEntities: true` y `synchronize: false`.

Por tanto, las entidades registradas no implican que TypeORM cree o actualice automáticamente las tablas.

## 3. Entidades identificadas en el backend

### 3.1. Barrio

**Archivo:** `backend/src/rutas/barrios/entities/barrios.entity.ts`

**Tabla asociada:** `btura_neighborhood`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo y restricciones DDL |
|---|---|---|
| `id` | `id` | UUID, PK |
| `commune` | `comuna` | VARCHAR(80), nullable |
| `name` | `nombre` | VARCHAR(120), NOT NULL |
| `geom` | `geom` | GEOMETRY(MULTIPOLYGON, 4326), NOT NULL |
| `is_active` | `isActive` | BOOLEAN, NOT NULL, DEFAULT TRUE |
| `updated_at` | — | TIMESTAMPTZ, NOT NULL, DEFAULT now(); no está mapeado en la entidad |
| `created_at` | `creadoEn` | TIMESTAMPTZ, NOT NULL, DEFAULT now() |

La entidad declara la geometría PostGIS con tipo `MultiPolygon` y SRID 4326. El DDL también contiene `updated_at`, que falta en la entidad.

### 3.2. Macroruta

**Archivo:** `backend/src/rutas/macrorutas/entities/macroruta.entity.ts`

**Tabla asociada:** `macroroute`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo y restricciones DDL |
|---|---|---|
| `id` | `id` | UUID, PK |
| `code` | `codigo` | VARCHAR(30), NOT NULL, UNIQUE |
| `name` | `nombre` | VARCHAR(120), NOT NULL |
| `geom` | `geom` | GEOMETRY(MULTILINESTRING, 4326), NOT NULL |
| `is_active` | `activo` | BOOLEAN, NOT NULL, DEFAULT TRUE |
| `updated_at` | `actualizadoEn` | TIMESTAMPTZ, NOT NULL, DEFAULT now() |
| `created_at` | `creadoEn` | TIMESTAMPTZ, NOT NULL, DEFAULT now() |

La entidad declara código único, geometría PostGIS `MultiLineString` con SRID 4326, estado y fechas. Los valores por defecto están definidos en el DDL, no en los decoradores TypeORM.

### 3.3. Microruta

**Archivo:** `backend/src/rutas/microrutas/entities/microruta.entity.ts`

**Tabla asociada:** `microroute`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo y restricciones DDL |
|---|---|---|
| `id` | `id` | UUID, PK |
| `macroroute_id` | `macroruta` | UUID, NOT NULL, FK a `macroroute.id` |
| `code` | `codigo` | VARCHAR(30), NOT NULL, UNIQUE |
| `name` | `nombre` | VARCHAR(120), NOT NULL |
| `geom` | `geom` | GEOMETRY(MULTILINESTRING, 4326), NOT NULL |
| `is_active` | `activo` | BOOLEAN, NOT NULL, DEFAULT TRUE |
| `updated_at` | `actualizadoEn` | TIMESTAMPTZ, NOT NULL, DEFAULT now() |
| `created_at` | `creadoEn` | TIMESTAMPTZ, NOT NULL, DEFAULT now() |

La entidad establece una relación `ManyToOne` obligatoria con `Macroruta`, mediante `macroroute_id`, y declara la geometría como `MultiLineString` con SRID 4326. Los valores por defecto están en el DDL, no en los decoradores TypeORM.

### 3.4. MicrorutaBarrio

**Archivo:** `backend/src/rutas/microrutas/entities/microruta-barrio.entity.ts`

**Tabla asociada:** `microroute_neighborhood`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo y restricciones DDL |
|---|---|---|
| `id` | `id` | UUID, PK |
| `neighborhood_id` | `barrio` | UUID, NOT NULL, FK a `btura_neighborhood.id` |
| `microroute_id` | `microruta` | UUID, NOT NULL, FK a `microroute.id` |
| `order_visit` | `ordenVisita` | INTEGER, NOT NULL, CHECK > 0 |
| `is_active` | — | BOOLEAN, NOT NULL, DEFAULT TRUE; no está mapeado en la entidad |

Esta entidad representa la relación entre microrutas y barrios. Utiliza dos relaciones `ManyToOne`, ambas obligatorias, y registra el orden de visita. El DDL impone unicidad para el par microruta/barrio y para el orden dentro de una microruta; la entidad solo declara la primera restricción. `is_active` también falta en el mapeo TypeORM.

## 4. Relaciones identificadas

Las relaciones declaradas en las entidades son:

- Una microruta referencia una macroruta mediante `macroroute_id`.
- Una relación de microruta y barrio referencia una entidad `Barrio` mediante `neighborhood_id`.
- Una relación de microruta y barrio referencia una entidad `Microruta` mediante `microroute_id`.

La entidad `MicrorutaBarrio` funciona como entidad intermedia para representar la asociación entre microrutas y barrios, incluyendo el orden de visita.

## 5. Comparación con el diccionario de datos

El documento `docs/DATABASE_DESIGN.md` describe una propuesta de 23 entidades remitida por el equipo de Base de Datos.

En la revisión del código del backend se identificaron cuatro entidades TypeORM correspondientes al módulo de rutas:

- `btura_neighborhood`
- `macroroute`
- `microroute`
- `microroute_neighborhood`

Este documento analiza únicamente esas cuatro entidades del módulo de rutas; no afirma que las demás entidades del diccionario estén ausentes del backend. Otros módulos contienen, por ejemplo, entidades para conductores y vehículos. No se presenta aquí un inventario completo de todas las entidades del proyecto.

## 6. Diferencias y elementos pendientes de verificar

Al comparar las entidades del backend con el diccionario de datos, se identifican los siguientes puntos:

- Las geometrías PostGIS sí están declaradas en el DDL y en las entidades de barrio, macroruta y microruta, con SRID 4326.
- El DDL y TypeORM declaran algunas restricciones de unicidad, pero no coinciden completamente: falta en entidades la unicidad SQL del orden de visita; el DDL también hace único el nombre del barrio.
- La entidad `MicrorutaBarrio` no mapea `is_active`; la entidad `Barrio` no mapea `updated_at`.
- Los defaults SQL (`TRUE` y `now()`) no se reflejan como defaults en los decoradores TypeORM.
- `database/migrations/` contiene el esquema vigente, incluida la tabla común
  `staff_availability` (`038_create_staff_availability.sql`) y su auditoría
  (`039_create_staff_availability_log.sql`).
- Las tablas físicas deben crearse mediante esas migraciones y los triggers;
  `synchronize: false` impide que TypeORM las genere automáticamente.
- La aprobación funcional del esquema y de sus restricciones debe contrastarse
  con el equipo de Base de Datos y los issues vigentes.

Estos puntos se registran como diferencias entre el código revisado y la propuesta documental, no como errores confirmados de la base de datos.

## 7. Estado de implementación

| Componente | Estado observado |
|---|---|
| Configuración TypeORM | Configurada en el backend |
| Conexión PostgreSQL | Configurada en la aplicación |
| Entidad Barrio | Declarada y registrada |
| Entidad Macroruta | Declarada y registrada |
| Entidad Microruta | Declarada y registrada |
| Entidad MicrorutaBarrio | Declarada y registrada |
| Entidad StaffAvailability | Declarada y registrada en PersonalModule |
| Relaciones entre las cuatro entidades | Declaradas en TypeORM |
| Migraciones en `database/migrations/` | Esquema vigente versionado en SQL |
| Esquema físico aprobado | Debe verificarse contra las migraciones vigentes y las decisiones del equipo |
| Otras entidades de dominio | Existen en otros módulos; no se inventarían en este mapeo limitado a rutas |

## 8. Fuentes consultadas

- `backend/src/app.module.ts`
- `backend/src/rutas/rutas.module.ts`
- `backend/src/rutas/barrios/entities/barrios.entity.ts`
- `backend/src/rutas/macrorutas/entities/macroruta.entity.ts`
- `backend/src/rutas/microrutas/entities/microruta.entity.ts`
- `backend/src/rutas/microrutas/entities/microruta-barrio.entity.ts`
- `backend/package.json`
- `docs/DATABASE_DESIGN.md`
- `database/README.md`
- `docs/base-de-datos/README.md`

---

**Nota:** Este documento refleja únicamente los archivos y configuraciones revisados en la rama actual. Cualquier cambio posterior en el modelo de datos deberá actualizarse en esta documentación.
