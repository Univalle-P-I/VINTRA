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

| Método y ruta | Roles | Descripción y respuesta |
| --- | --- | --- |
| `GET /macrorutas?isActive=` | `ADMIN`, `OP` | Lista con filtros opcionales; devuelve geometría y estado. `200` |
| `POST /macrorutas` | `ADMIN` | Crea usando `code`, `name` y `geom`. `201`, `400`, `409` |
| `GET /macrorutas/:id` | `ADMIN`, `OP` | Detalle con campos contractuales `id`, `code`, `name`, `geom` e `isActive`. `200`, `400`, `404` |
| `GET /microrutas?macrorouteId=&isActive=` | `ADMIN`, `OP` | Lista con filtros opcionales; devuelve geometría y estado. `200` |
| `POST /microrutas` | `ADMIN` | Crea usando `macrorouteId`, `code`, `name` y `geom`. `201`, `400`, `404`, `409` |
| `GET /microrutas/:id` | `ADMIN`, `OP` | Detalle con campos contractuales y `neighborhoods` ordenados, cada uno con su barrio. `200`, `400`, `404` |
| `GET /microrutas/:id/barrios` | `ADMIN`, `OP` | Lista las asociaciones ordenadas. `200`, `400`, `404` |
| `PUT /microrutas/:id/barrios` | `ADMIN` | Reemplaza las asociaciones con `{ "items": [...] }`. `200`, `400`, `404`, `409` |
| `GET /barrios?isActive=` | `ADMIN`, `OP` | Lista barrios con geometría y estado; filtro opcional. `200`, `400` |
| `GET /barrios/:id` | `ADMIN`, `OP` | Detalle contractual con geometría y estado. `200`, `400`, `404` |

Todos los endpoints requieren un token Bearer y pueden responder `401` o
`403` si el usuario no tiene uno de los roles permitidos.

Los `GET` por `:id` responden `400` si el identificador no es un UUID válido.
Los `POST` de macrorutas y microrutas responden `409` si el `codigo` ya existe.

## Autenticación

`JwtAuthGuard` y `RolesGuard` están registrados globalmente. Estos endpoints no
son públicos: las lecturas permiten `ADMIN` y `OP`; la creación y el reemplazo
de asociaciones se reservan a `ADMIN`, según `docs/openapi.yaml`.

## Reglas de negocio

- `name` es una cadena no vacía de hasta 120 caracteres.
- `code` es una cadena no vacía de hasta 30 caracteres. No se aplica una
  expresión de formato ni normalización. Es único en su tabla; un duplicado
  responde `409`.
- Al crear una macroruta o microruta se acepta `geom` como GeoJSON
  `MultiLineString`. Es obligatorio: `coordinates` debe contener líneas con
  al menos dos puntos; cada punto debe tener exactamente dos valores numéricos
  finitos, con longitud entre -180 y 180 y latitud entre -90 y 90. Se almacena
  como geometría PostGIS con SRID 4326. Una geometría inválida responde `400`.
- Ejemplo mínimo de `POST /macrorutas`:

  ```json
  {
    "name": "Macroruta Norte",
    "code": "MAC-001",
    "geom": {
      "type": "MultiLineString",
      "coordinates": [[[-76.53, 3.45], [-76.52, 3.46]]]
    }
  }
  ```

- Una microruta requiere una macroruta existente; si no existe, responde `404`
  y no se guarda nada.
- `PUT /microrutas/:id/barrios` reemplaza la colección completa. El cuerpo
  admite `{ "items": [{ "neighborhoodId": "<uuid>", "orderVisit": 1 }] }`;
  `items: []` elimina todas las asociaciones. Deben existir la microruta y
  todos los barrios. IDs u órdenes repetidos en la solicitud responden `400`;
  restricciones concurrentes responden `409`.
- Las entradas se validan con DTO: se rechazan propiedades desconocidas y
  valores inválidos con `400`. `geom` es un campo admitido en los DTO de
  creación de macroruta y microruta.
- Los errores usan el formato `statusCode`, `code`, `message`, `details` y
  `requestId`.

## Forma de las respuestas

Los listados de macrorutas y microrutas devuelven `id`, `code`, `name`, `geom`
y `isActive`; los filtros `isActive` y `macrorouteId` se validan como
parámetros contractuales. Los barrios responden con `id`, `commune`, `name`,
`geom` e `isActive`. Los listados seleccionan la geometría PostGIS en la misma
consulta, sin N+1. Las asociaciones y el campo `neighborhoods` del detalle de
microruta usan `id`, `microrouteId`, `neighborhoodId`, `orderVisit` y el barrio
contractual anidado.

El seeder `database/seeders/010_insert_btura_neighborhood.sql` proporciona
barrios sintéticos para probar consultas y asociaciones desde una base recién
preparada. No son límites oficiales ni deben usarse en producción; la carga de
geometrías reales requiere una fuente oficial y queda como trabajo separado.
El seeder es repetible.

## Correspondencia con el diccionario de BD

| Entidad | Tabla |
| --- | --- |
| `Macroruta` | `macroroute` |
| `Microruta` | `microroute` |
| `Barrio` | `btura_neighborhood` |
| `MicrorutaBarrio` | `microroute_neighborhood` |

## Pruebas

Las pruebas unitarias usan repositorios simulados y no requieren base de datos:

La prueba de arranque [main.spec.ts](../main.spec.ts) aísla `CORS_ORIGIN` y
`PORT` de las variables del entorno.

```bash
cd backend
npm test -- --runInBand
```

Las pruebas e2e necesitan Node.js 24 y una base vacía llamada `vintra_test`
con PostgreSQL y PostGIS. El comando de preparación aplica migraciones,
seeders y triggers del repositorio; está protegido para rechazar cualquier otra
base:

```bash
# Desde la raíz, copia y ajusta la configuración E2E para tu servicio PostGIS.
if [ ! -f .env.e2e ]; then cp e2e.env.example .env.e2e; fi

cd backend
npm run test:e2e:prepare
npm run test:e2e -- --runInBand
```

En PowerShell, crea la copia desde `backend/` solo si aún no existe:
`if (-not (Test-Path ..\.env.e2e)) { Copy-Item ..\e2e.env.example ..\.env.e2e }`.
Los dos comandos cargan ese archivo si existe; las variables
definidas en el entorno del proceso tienen prioridad. Jest también se detiene si
`POSTGRES_DB` no es `vintra_test`. La configuración debe apuntar a una base de
prueba vacía, nunca a la base de desarrollo o producción.

## Pendientes

- `docs/openapi.yaml` v1 es la fuente contractual para la geometría
  `MultiLineString`; `docs/API_SPECIFICATION.md` contiene una descripción
  anterior de macroruta como área y no debe prevalecer sobre v1.
- Horarios (`schedule`, `microroute_schedule`) quedan fuera de este alcance.
