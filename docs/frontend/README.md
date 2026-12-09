# Frontend

Guía de la aplicación web de VINTRA y de su integración con el backend.

## Stack y requisitos

- React con Vite y componentes en JavaScript/TypeScript.
- `fetch` a través de un cliente propio (`src/api/client.ts`) para consultar la API; Axios solo se usa en el indicador de conexión.
- TypeScript con verificación estricta (`npm run typecheck`) y tipos de la API generados desde el contrato.
- Node.js 22.13 o superior; CI usa Node.js 22 y el Dockerfile usa Node.js 22 Alpine.
- npm con las versiones fijadas en [frontend/package-lock.json](../../frontend/package-lock.json).

## Estructura actual

```text
frontend/
├── Dockerfile
├── index.html
├── package.json
├── vite.config.js
├── public/                 # Recursos estáticos
└── src/
    ├── main.jsx            # Punto de entrada
    ├── App.jsx             # Navegación entre landing, acceso y consola
    ├── LandingPage.tsx
    ├── LoginPage.tsx       # Inicio de sesión real contra la API
    ├── Shell.tsx           # Navegación administrativa
    ├── api/
    │   ├── schema.d.ts     # GENERADO desde docs/openapi.yaml (no editar)
    │   ├── types.ts        # Alias legibles de los esquemas del contrato
    │   └── client.ts       # fetch + token + errores + renovación de sesión
    ├── auth/
    │   ├── auth-api.ts     # login, me, logout y equivalencia de roles
    │   └── session-store.ts
    ├── FleetPanel.tsx
    ├── PeoplePanel.tsx
    ├── RoutePanel.tsx
    ├── OperationsPanel.tsx
    ├── ConnectionStatus.jsx
    ├── ui.tsx              # Componentes compartidos
    ├── styles/
    └── test/
```

La separación en carpetas `components/`, `views/`, `context/` y `services/` es una posible evolución; esas carpetas todavía no existen en esta versión.

## Integración y alcance

[ConnectionStatus.jsx](../../frontend/src/ConnectionStatus.jsx) lee `VITE_API_URL` y consulta `GET /health` y `GET /health/db` mediante Axios. El contrato normativo de rutas, requests, responses, errores y roles está en [OpenAPI v1](../openapi.yaml) y en la [especificación común](../API_SPECIFICATION.md). `x-vintra-implementation-status` distingue operaciones disponibles en runtime de las que las PR posteriores deben implementar.

### Tipos del contrato

Los tipos de requests y responses **no se escriben a mano**: `npm run api:types` los genera desde [OpenAPI v1](../openapi.yaml) en `src/api/schema.d.ts`, y las pantallas los importan desde `src/api/types.ts`. Si el contrato cambia:

1. Ejecuta `npm run api:types`.
2. Ejecuta `npm run typecheck`: TypeScript señala cada pantalla que usa un campo que ya no existe o con otro tipo.
3. Incluye el `schema.d.ts` regenerado en la misma PR.

La CI regenera el archivo y falla si no coincide con el contrato, y también ejecuta la verificación de tipos.

### Autenticación

`LoginPage` envía email y contraseña a `POST /api/v1/auth/login`. El rol de la consola lo entrega el backend según los perfiles de la cuenta (`ADMIN` → Administrador, `OP` → Jefe de operaciones, `DRIVER` → Conductor); la pantalla no permite elegirlo. Los tokens se guardan en `sessionStorage`. El cliente HTTP agrega el token a cada petición y, ante un `401`, intenta renovar la sesión una vez con `POST /auth/refresh`; si no puede, vuelve al login con un aviso. El rol Ciudadano no existe en v1: la consulta pública de rutas queda en la página de inicio, sin cuenta.

Mientras el backend no publique `GET /auth/me`, `POST /auth/refresh` y `POST /auth/logout`, la sesión no se recupera al recargar la página y se cierra cuando vence el access token (15 minutos).

### Pantallas conectadas

Las operaciones están agrupadas por recurso en `src/api/resources.ts`. Cada pantalla consulta con `useApiQuery` (estados de carga, error con reintento y recarga después de guardar) y traduce los `details` de un error `400` a los campos del formulario con `fieldErrors`.

| Pantalla | Operaciones | Quién escribe |
| --- | --- | --- |
| Gestión de flota | `GET/POST /vehicles`, `PATCH /vehicles/{id}/status`, `GET /vehicle-types`, `GET /vehicles/statuses` | Registrar: `ADMIN`. Cambiar estado: `ADMIN` y `OP`, solo hacia las transiciones que devuelve `/vehicles/statuses`. |
| Gestión de personal | `GET/POST /cuadrillas`, `GET/POST /personal/crew-members`, `GET /personal/drivers`, `PATCH /personal/drivers/{id}` | `ADMIN` |
| Gestión de rutas | `GET/POST /macrorutas`, `GET/POST /microrutas`, `GET /barrios`, `GET /microrutas/{id}/barrios`, `GET/POST /schedules` | Rutas: `ADMIN`. Horarios: `ADMIN` y `OP`. |
| Gestión de operación | `GET/POST /assignments` (filtros `from`, `to`, `crewId`, `vehicleId`, `microrouteId`) | `ADMIN` y `OP`, según `x-vintra-roles`. |
| Resumen | `GET /dashboard/summary?date=` | Solo consulta |
| Mapa | `GET /map-data` | Solo consulta |
| Mi recorrido (conductor) | `GET /assignments/me?date=` | Solo consulta |

Los permisos de la interfaz (`CAN_MANAGE` en `navigation.ts`) siguen `x-vintra-roles` del contrato; el backend los vuelve a validar.

**Gestión de flota.** Además de registrar vehículos (`ADMIN`) y cambiar su estado operativo (`ADMIN` y `OP`):

- **Ver** abre la hoja de vida: el detalle actual del vehículo (`GET /vehicles/{id}`) y sus asignaciones de los últimos y próximos 30 días (`GET /assignments?vehicleId=`).
- **Editar** (`ADMIN`) cambia placa, tipo, capacidades y registro activo con `PATCH /vehicles/{id}`, enviando solo los campos modificados. El estado operativo no se edita aquí: sigue en **Cambiar estado**, que solo ofrece las transiciones permitidas. Al desactivar un vehículo se listan sus asignaciones programadas o en curso de los próximos 60 días, porque el backend no las cancela.
- El filtro **Registro** consulta los vehículos inactivos con `GET /vehicles?isActive=false` (sin el parámetro el backend solo devuelve los activos); desde ahí se reactivan con **Editar**.
- **Tipos de vehículo** (`ADMIN` y `OP`) lista los tipos activos e inactivos (`GET /vehicle-types` y `?isActive=false`), crea (`POST`) y edita o desactiva (`PATCH /vehicle-types/{id}`). Un tipo inactivo no se ofrece al registrar ni al editar, pero los vehículos que ya lo usan lo conservan.

Las macro y microrrutas exigen su trazado como GeoJSON `MultiLineString` en EPSG:4326. El formulario acepta pegar un `LineString`, `MultiLineString`, `Feature` o `FeatureCollection` de líneas (por ejemplo, exportado desde geojson.io) y `geometry.ts` lo convierte y valida antes de enviarlo.

La sección **Cuentas de usuario** muestra un aviso hasta que el backend publique `GET/POST /users`; sin ese módulo los conductores se identifican por los últimos caracteres del id de su cuenta.

### Alcance y operaciones pendientes

La aplicación ya no guarda datos de negocio en memoria: todas las pantallas consumen el contrato. Cuando una operación todavía no existe, el backend responde `404 NOT_FOUND` y la pantalla muestra un aviso de servicio pendiente (`PendingService`) con la operación que falta, en lugar de un error. Cuando el backend la publique, la pantalla funciona sin cambios.

Esta entrega incluye la creación de asignaciones: `GET /schedules` ahora entrega, para cada día, el ID de su asociación `microroute_schedule`, que el formulario envía como `microrouteScheduleId` a `POST /assignments`. `GET/POST /schedules`, `GET/POST /assignments` y `GET /assignments/me` están implementados; **Gestión de operación**, **Mi recorrido** y los horarios de **Rutas** usan datos reales.

Fuera del alcance de esta entrega y aún pendientes de implementación en backend están `GET /users`, `POST /users`, `GET /dashboard/summary`, `GET /map-data`, las posiciones de seguimiento y `GET /auth/me`, `POST /auth/refresh` y `POST /auth/logout`. La interfaz debe seguir mostrando sus estados de servicio pendiente de forma explícita; no se presentan como datos vacíos ni como flujos terminados. Mientras tanto:

- **Resumen** cuenta vehículos disponibles, cuadrillas y microrrutas con los endpoints que ya existen; no muestra cifras de asignaciones.
- **Mapa** y **Seguimiento** dibujan los trazados de rutas y barrios; las posiciones llegarán con `GET /map-data`.
- **Mi recorrido** no dibuja la microrruta del conductor: `GET /map-data`, `/macrorutas` y `/microrutas` solo admiten `ADMIN` y `OP`.
- La tabla de asignaciones muestra un identificador abreviado del conductor porque `GET /users` aún no permite resolver su nombre. La gestión de cuentas y los datos consolidados del resumen no forman parte del alcance de esta entrega.

`GET /assignments` y `GET /assignments/me` paginan (20 por defecto, máximo 100). El frontend pide 100 y, si la página llega completa, avisa que puede haber más y sugiere usar los filtros.

### Errores frente a datos vacíos

Un error de carga nunca se presenta como "no hay datos":

- Las cifras (`Figure`) muestran **—** con la nota "No se pudo cargar", "Servicio pendiente" o "Cargando…" cuando su consulta no tiene respuesta, en lugar de un `0` que haría creer que no hay asignaciones o vehículos.
- Si `GET /map-data` falla por un motivo distinto de servicio pendiente, o fallan los trazados de rutas que lo reemplazan, el mapa muestra el error con **Reintentar** en lugar de un mapa vacío.
- Los pasos de "Para empezar" del resumen solo aparecen cuando se sabe si faltan; si su consulta falló, no se marcan como hechos ni como pendientes.

### Asociación diaria de horarios para asignaciones

`POST /assignments` exige `microrouteScheduleId`, que es el id de **un día** del horario (tabla `microroute_schedule`). `GET /schedules` agrupa las asociaciones para mostrar horarios, pero también devuelve `days[]` con `dayOfWeek` y `microrouteScheduleId`. El formulario filtra por la fecha seleccionada y envía el identificador de la asociación del día correspondiente; nunca sustituye ese valor por `schedule.id`. Si este dato no llega, el formulario informa el problema y evita enviar una asignación inválida.

```yaml
days:
  type: array
  items:
    type: object
    required: [dayOfWeek, microrouteScheduleId]
    properties:
      dayOfWeek: { type: integer, minimum: 1, maximum: 7 }
      microrouteScheduleId: { type: string, format: uuid }
```

## Ejecución y validación

Sigue el [modo desarrollo del README raíz](../../README.md#modo-desarrollo-vite-en-5173) para preparar `.env`, PostgreSQL y el origen CORS de desarrollo. Desde `frontend/`:

```bash
npm ci
npm run dev
```

Para validar y compilar:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

Vite genera la salida de producción en `frontend/dist/`. `VITE_API_URL` y `VITE_BASE_PATH` se fijan durante la compilación; cambia esos valores antes de construir la imagen para cada entorno.

## Responsabilidad documental

- Estado: `En revisión`.
- Responsable: Célula Backend / Frontend, con aportes de UI/UX.
- Mantén aquí las rutas, pantallas, roles visibles, estados de error y criterios de accesibilidad.
- Enlaza las decisiones compartidas desde [arquitectura](../arquitectura/README.md) y los flujos desde [UI/UX](../ui-ux/README.md).
