# Módulo de Rutas

Andamiaje del módulo de Rutas para integrarlo con los recursos de planificación
del backend. **No implementa operaciones funcionales** de creación, consulta ni
asociación geográfica: el issue [#79 (VIN-027)](https://github.com/Univalle-P-I/VINTRA/issues/79)
debe implementar las rutas, payloads y permisos publicados en
[`docs/openapi.yaml`](../../../docs/openapi.yaml).

> El contrato HTTP de rutas v1 es normativo. Las entidades actuales aún no
> mapean todas las columnas geométricas (`geom`, PostGIS); la implementación
> debe mapearlas a GeoJSON WGS84 sin cambiar el payload publicado.

## Estructura

```text
rutas/
├── rutas.module.ts
├── rutas.module.spec.ts
├── macrorutas/   controller, service, entities/macroruta, dto/
├── microrutas/   controller, service, entities/microruta + microruta-barrio, dto/
└── barrios/      controller, service, entities/barrios, dto/
```

## Dependencias entre componentes

```mermaid
flowchart TD
  App[AppModule] --> Rutas[RutasModule]
  Rutas --> TO["TypeOrmModule.forFeature"]
  Rutas --> MC[MacrorutasController] --> MS[MacrorutasService] --> Ma[(Macroruta)]
  Rutas --> MiC[MicrorutasController] --> MiS[MicrorutasService]
  MiS --> Mi[(Microruta)]
  MiS --> MB[(MicrorutaBarrio)]
  Rutas --> BC[BarriosController] --> BS[BarriosService] --> Ba[(Barrio)]
  Mi -->|N a 1| Ma
  MB -->|N a 1| Mi
  MB -->|N a 1| Ba
```

| Componente | Depende de |
| --- | --- |
| `MacrorutasController` | `MacrorutasService` |
| `MicrorutasController` | `MicrorutasService` |
| `BarriosController` | `BarriosService` |
| `MacrorutasService` | Repositorio de `Macroruta` |
| `MicrorutasService` | Repositorios de `Microruta` y `MicrorutaBarrio` |
| `BarriosService` | Repositorio de `Barrio` |

Reglas del diseño:

- Cada servicio inyecta solo sus propios repositorios; no hay dependencias
  entre servicios, así se evitan ciclos.
- Relaciones: `Macroruta 1 — N Microruta`; `Microruta N — M Barrio` mediante
  `MicrorutaBarrio` (con `order_visit`).
- `RutasModule` exporta los tres servicios; no exporta `TypeOrmModule`.
- `AppModule` carga las entidades con `autoLoadEntities: true` y
  `synchronize: false`: este módulo no crea tablas.

## Correspondencia con el diccionario de BD

| Entidad | Tabla |
| --- | --- |
| `Macroruta` | `macroroute` |
| `Microruta` | `microroute` |
| `Barrio` | `btura_neighborhood` |
| `MicrorutaBarrio` | `microroute_neighborhood` |

## Pendientes

- Alinear entidades y migraciones con el DDL vigente.
- Implementar en `/api/v1` las operaciones de rutas/barrios y permisos de OpenAPI v1.
- Mapear PostGIS SRID 4326 a GeoJSON según los schemas publicados.
- Validar DTOs conforme a OpenAPI y las restricciones SQL.
- Horarios (`schedule`, `microroute_schedule`) quedan fuera de este alcance.
