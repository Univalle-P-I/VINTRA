# Módulo de Rutas

Módulo de Rutas del backend: creación y consulta de macrorutas, microrutas y
barrios, y asociación de barrios a una microruta. Implementa
[#79 (VIN-027)](https://github.com/Univalle-P-I/VINTRA/issues/79).

Las entidades mapean el esquema documentado en `docs/DATABASE_DESIGN.md` y las
migraciones SQL de `database/migrations/`.

## Estructura

```text
rutas/
├── rutas.module.ts
├── rutas.module.spec.ts
├── macrorutas/   controller, service, entities/macroruta, dto/
├── microrutas/   controller, service (+ spec), entities/microruta + microruta-barrio, dto/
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
  MiS --> Ma
  MiS --> Ba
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
| `MicrorutasService` | Repositorios de `Microruta`, `MicrorutaBarrio`, `Macroruta` y `Barrio` |
| `BarriosService` | Repositorio de `Barrio` |

Reglas del diseño:

- Cada servicio inyecta repositorios, no otros servicios; no hay dependencias
  entre servicios, así se evitan ciclos. `MicrorutasService` inyecta además los
  repositorios de `Macroruta` y `Barrio` para validar la macroruta padre y los
  barrios asociados.
- Relaciones: `Macroruta 1 — N Microruta`; `Microruta N — M Barrio` mediante
  `MicrorutaBarrio` (con `order_visit`).
- `RutasModule` exporta los tres servicios; no exporta `TypeOrmModule`.
- `AppModule` carga las entidades con `autoLoadEntities: true` y
  `synchronize: false`: este módulo no crea tablas.

## Endpoints

Prefijo global `/api/v1` (excepto `/health`). La documentación OpenAPI se
publica en `/api/docs`.

| Método y ruta | Descripción | Respuestas |
| --- | --- | --- |
| `POST /macrorutas` | Crea una macroruta | 201, 400, 409 |
| `GET /macrorutas` | Lista macrorutas | 200 |
| `GET /macrorutas/:id` | Detalle de una macroruta | 200, 400, 404 |
| `POST /microrutas` | Crea una microruta; exige una macroruta existente | 201, 400, 404, 409 |
| `GET /microrutas` | Lista microrutas | 200 |
| `GET /microrutas/:id` | Detalle con macroruta y barrios ordenados por `ordenVisita` | 200, 400, 404 |
| `POST /microrutas/:id/barrios` | Asocia barrios a una microruta y devuelve el detalle | 201, 400, 404, 409 |
| `GET /barrios` | Lista barrios (solo lectura) | 200 |
| `GET /barrios/:id` | Detalle de un barrio | 200, 400, 404 |

Todos los endpoints también pueden responder `401` si falta un token Bearer
válido.

Los `GET` por `:id` responden `400` si el identificador no es un UUID válido.
Los `POST` de macrorutas y microrutas responden `409` si el `codigo` ya existe.

## Autenticación

Todos los endpoints requieren un token Bearer: `JwtAuthGuard` está registrado
como guard global y estos controladores no usan `@Public()`. Ningún endpoint
usa `@Roles()`, por lo que cualquier usuario autenticado puede acceder. La
política de acceso por rol está pendiente de definición.

## Reglas de negocio

- `nombre` es una cadena no vacía de hasta 120 caracteres.
- `codigo`, que se guarda en la columna `code`, es obligatorio y debe ser una
  cadena no vacía de hasta 30 caracteres. No se aplica una expresión de
  formato ni normalización. Es único en su tabla; un duplicado responde `409`.
- Al crear una macroruta o microruta se acepta `geom` como GeoJSON
  `MultiLineString`. Es obligatorio: `coordinates` debe contener líneas con
  al menos dos puntos; cada punto debe tener al menos dos valores numéricos
  finitos, con longitud entre -180 y 180 y latitud entre -90 y 90. Se almacena
  como geometría PostGIS con SRID 4326. Una geometría inválida responde `400`.
- Ejemplo mínimo de `POST /macrorutas`:

  ```json
  {
    "nombre": "Macroruta Norte",
    "codigo": "MAC-001",
    "geom": {
      "type": "MultiLineString",
      "coordinates": [[[-76.53, 3.45], [-76.52, 3.46]]]
    }
  }
  ```

- Una microruta requiere una macroruta existente; si no existe, responde `404`
  y no se guarda nada.
- Al asociar barrios, deben existir la microruta y todos los barrios; si falta
  alguno, responde `404` y no se guarda nada.
- Un barrio repetido en la solicitud responde `400`, y uno ya asociado responde
  `409`; en ambos casos no se guarda nada.
- Un orden de visita repetido en la solicitud responde `400`, y uno ya usado
  en la microruta responde `409`.
- Las entradas se validan con DTO: se rechazan propiedades desconocidas y
  valores inválidos con `400`. `geom` es un campo admitido en los DTO de
  creación de macroruta y microruta.
- Los errores usan el formato `statusCode`, `code`, `message`, `details` y
  `requestId`.

## Forma de las respuestas

Las respuestas de detalle de macroruta incluyen `geom`; los listados no lo
incluyen. La creación de microruta devuelve la macroruta relacionada y `geom`,
sin `barrios`. El detalle de microruta y la respuesta al asociar barrios
incluyen la macroruta, `geom` y los barrios ordenados por `ordenVisita`.

## Correspondencia con el diccionario de BD

| Entidad | Tabla |
| --- | --- |
| `Macroruta` | `macroroute` |
| `Microruta` | `microroute` |
| `Barrio` | `btura_neighborhood` |
| `MicrorutaBarrio` | `microroute_neighborhood` |

## Pruebas

Las pruebas unitarias usan repositorios simulados y no requieren base de datos:

La prueba de arranque [main.spec.ts](../../main.spec.ts) aísla `CORS_ORIGIN` y
`PORT` de las variables del entorno.

```bash
cd backend
npm test -- --runInBand
```

## Pendientes

- Crear semillas para barrios, macrorutas y microrutas.
- Agregar pruebas de integración de rutas contra PostgreSQL.
- Cerrar VIN-014 (#66): definir el formato definitivo de errores, la
  paginación y cuándo usar `400` frente a `422`.
- Decidir la política de acceso por rol (`@Roles()`) y si algún endpoint debe
  ser público (`@Public()`).
- Documentar el esquema de seguridad Bearer en Swagger.
- Confirmar con BD si `geom` de macroruta debe ser multilínea: el DTO y el
  esquema actuales usan `MultiLineString`, pero [API_SPECIFICATION.md](../../../docs/API_SPECIFICATION.md)
  describe la macroruta como geometría de área.
- Horarios (`schedule`, `microroute_schedule`) quedan fuera de este alcance.
