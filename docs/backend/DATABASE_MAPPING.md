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

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo |
|---|---|---|
| `id` | `id` | UUID |
| `commune` | `comuna` | VARCHAR(100) |
| `name` | `nombre` | VARCHAR(150) |
| `created_at` | `creadoEn` | TIMESTAMPTZ |

La entidad representa los barrios mediante un identificador UUID, comuna, nombre y fecha de creación.

### 3.2. Macroruta

**Archivo:** `backend/src/rutas/macrorutas/entities/macroruta.entity.ts`

**Tabla asociada:** `macroroute`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo |
|---|---|---|
| `id` | `id` | UUID |
| `name` | `nombre` | VARCHAR(100) |
| `is_active` | `activo` | BOOLEAN |
| `updated_at` | `actualizadoEn` | TIMESTAMPTZ |
| `created_at` | `creadoEn` | TIMESTAMPTZ |

La entidad representa una macroruta e incluye su nombre, estado de actividad y fechas de creación y actualización.

### 3.3. Microruta

**Archivo:** `backend/src/rutas/microrutas/entities/microruta.entity.ts`

**Tabla asociada:** `microroute`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo |
|---|---|---|
| `id` | `id` | UUID |
| `macroroute_id` | `macroruta` | Relación con Macroruta |
| `name` | `nombre` | VARCHAR(100) |
| `is_active` | `activo` | BOOLEAN |
| `updated_at` | `actualizadoEn` | TIMESTAMPTZ |
| `created_at` | `creadoEn` | TIMESTAMPTZ |

La entidad establece una relación `ManyToOne` con `Macroruta`, mediante la columna `macroroute_id`. La relación está declarada como obligatoria (`nullable: false`).

### 3.4. MicrorutaBarrio

**Archivo:** `backend/src/rutas/microrutas/entities/microruta-barrio.entity.ts`

**Tabla asociada:** `microroute_neighborhood`

| Campo en PostgreSQL | Propiedad en TypeScript | Tipo |
|---|---|---|
| `id` | `id` | UUID |
| `neighborhood_id` | `barrio` | Relación con Barrio |
| `microroute_id` | `microruta` | Relación con Microruta |
| `order_visit` | `ordenVisita` | INT |

Esta entidad representa la relación entre microrutas y barrios. Utiliza dos relaciones `ManyToOne`, ambas obligatorias, y registra el orden de visita mediante `order_visit`.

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

Las demás entidades del diccionario no fueron identificadas en la búsqueda realizada sobre `backend/src`.

Esto no significa que estén descartadas del diseño; significa que no se encontró su implementación como entidades en el código revisado.

## 6. Diferencias y elementos pendientes de verificar

Al comparar las entidades del backend con el diccionario de datos, se identifican los siguientes puntos:

- Las geometrías PostGIS descritas para barrios, macrorutas y microrutas no aparecen declaradas en las entidades revisadas.
- No se observaron restricciones de unicidad explícitas en estas cuatro entidades.
- No se declararon explícitamente valores por defecto para las columnas revisadas.
- La carpeta `database/migrations/` contiene 37 migraciones versionadas, desde
  `000_create_extensions.sql` hasta `036_create_vehicle_position_log.sql`.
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
| Relaciones entre las cuatro entidades | Declaradas en TypeORM |
| Migraciones en `database/migrations/` | 37 archivos presentes |
| Esquema físico aprobado | Pendiente de verificar |
| Resto de entidades del diccionario | Sin implementación identificada en la búsqueda realizada |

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
