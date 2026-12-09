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

**Cuenta.** La barra lateral y la superior muestran el nombre de quien inició sesión (`GET /auth/me`) junto a su rol. **Cambiar contraseña**, en la barra lateral, usa `PATCH /auth/password`: pide la contraseña actual y valida en el navegador las reglas del contrato (8 a 128 caracteres, con mayúscula, minúscula, número y símbolo). El backend responde `401` si la actual no es correcta y, al cambiarla, cierra las demás sesiones de la cuenta y mantiene la actual.

### Pantallas conectadas

Las operaciones están agrupadas por recurso en `src/api/resources.ts`. Cada pantalla consulta con `useApiQuery` (estados de carga, error con reintento y recarga después de guardar) y traduce los `details` de un error `400` a los campos del formulario con `fieldErrors`.

| Pantalla | Operaciones | Quién escribe |
| --- | --- | --- |
| Gestión de flota | `GET/POST /vehicles`, `PATCH /vehicles/{id}/status`, `GET /vehicle-types`, `GET /vehicles/statuses` | Registrar: `ADMIN`. Cambiar estado: `ADMIN` y `OP`, solo hacia las transiciones que devuelve `/vehicles/statuses`. |
| Gestión de personal | `GET/POST/PATCH/DELETE /cuadrillas`, `/personal/crew-members` y `/personal/drivers`; `GET/PUT` de disponibilidad; `GET/POST/PATCH /users`, `POST /users/{id}/profiles` y `POST /auth/password-reset-requests`; `GET /assignments` para el detalle del conductor | `ADMIN`; la disponibilidad también `OP` |
| Gestión de rutas | `GET/POST /macrorutas`, `GET/POST /microrutas`, `GET /barrios`, `GET /microrutas/{id}/barrios`, `GET/POST /schedules` | Rutas: `ADMIN`. Horarios: `ADMIN` y `OP`. |
| Gestión de operación | `GET/POST /assignments` (filtros `from`, `to`, `crewId`, `driverId`, `assignmentStatus`, `vehicleId`, `microrouteId`), `PATCH /assignments/{id}`, `GET /assignments/{id}/work-order` y `/history`, `GET /drivers/{id}/availability`, `GET /map-data` | `ADMIN` y `OP`, según `x-vintra-roles`. |
| Resumen | `GET /dashboard/summary?date=` | Solo consulta |
| Mapa | `GET /map-data` | Solo consulta |
| Mi recorrido (conductor) | `GET /assignments/me?date=` | Solo consulta |

Los permisos de la interfaz (`CAN_MANAGE` en `navigation.ts`) siguen `x-vintra-roles` del contrato; el backend los vuelve a validar.

**Gestión de flota.** Además de registrar vehículos (`ADMIN`) y cambiar su estado operativo (`ADMIN` y `OP`):

- **Ver** abre la hoja de vida: el detalle actual del vehículo (`GET /vehicles/{id}`) y sus asignaciones de los últimos y próximos 30 días (`GET /assignments?vehicleId=`).
- **Editar** (`ADMIN`) cambia placa, tipo, capacidades y registro activo con `PATCH /vehicles/{id}`, enviando solo los campos modificados. El estado operativo no se edita aquí: sigue en **Cambiar estado**, que solo ofrece las transiciones permitidas. Al desactivar un vehículo se listan todos sus recorridos en curso, incluidos los que ya pasaron su hora de fin, y las asignaciones programadas de los próximos 60 días, porque el backend no las cancela.
- El filtro **Registro** consulta los vehículos inactivos con `GET /vehicles?isActive=false` (sin el parámetro el backend solo devuelve los activos); desde ahí se reactivan con **Editar**.
- **Tipos de vehículo** (`ADMIN` y `OP`) lista los tipos activos e inactivos (`GET /vehicle-types` y `?isActive=false`), crea (`POST`) y edita o desactiva (`PATCH /vehicle-types/{id}`). Un tipo inactivo no se ofrece al registrar ni al editar, pero los vehículos que ya lo usan lo conservan.

Las macro y microrrutas exigen su trazado como GeoJSON `MultiLineString` en EPSG:4326. El formulario acepta pegar un `LineString`, `MultiLineString`, `Feature` o `FeatureCollection` de líneas (por ejemplo, exportado desde geojson.io) y `geometry.ts` lo convierte y valida antes de enviarlo.

**Conductores.** Un conductor es una cuenta con rol Conductor más una fila en `driver` (`POST /personal/drivers`); sin esa fila no aparece en la lista ni se le puede asignar. Por eso:

- **Crear cuenta** con rol Conductor registra también al conductor, con la cuadrilla elegida en el mismo formulario.
- **Registrar conductor** convierte en conductor una cuenta con rol Conductor que aún no lo es. Solo ofrece cuentas activas sin ninguna fila en `driver`, activa o inactiva, porque el backend no impide registrar dos veces la misma cuenta.
- **Ver** muestra la cuenta, la cuadrilla y las asignaciones de los últimos y próximos 30 días. Se consultan con `GET /assignments?driverId=`.
- **Desactivar** pide confirmación y lista sus asignaciones programadas o en curso de los próximos 60 días, porque desactivarlo no las cancela.

Los nombres de los conductores salen de una consulta propia, `GET /users?userRole=DRIVER`, que no depende del buscador de **Cuentas de usuario**. `GET /users` es solo para `ADMIN`: el jefe de operaciones ve cada conductor por el final del id de su cuenta.

**Cuentas de usuario** (`ADMIN`). Cada fila tiene cuatro acciones:

- **Editar:** nombres, apellidos, correo y teléfono con `PATCH /users/{id}`, enviando solo lo que cambió. El documento no se edita. Si la persona aún no ha definido su contraseña, cambiar el correo invalida el enlace anterior y el backend envía uno nuevo al correo nuevo.
- **Desactivar / Activar:** una cuenta puede ingresar solo con `isActive = true` y `userStatus = ACTIVE`. Desactivar envía `userStatus: INACTIVE` y el backend cierra sus sesiones; activar deja ambos campos habilitados. La propia cuenta no se puede desactivar desde aquí (se identifica con `GET /auth/me`).
- **Agregar rol:** `POST /users/{id}/profiles`; un `409` significa que ya tiene ese rol. Si el rol es Conductor y la cuenta no tiene fila en `driver`, también la registra con la cuadrilla elegida. `GET /users` devuelve un solo rol por cuenta (el primer perfil activo), así que el rol agregado no se ve en la tabla.
- **Enviar enlace:** `POST /auth/password-reset-requests` con el correo de la cuenta. Solo se ofrece a cuentas activas con correo; el backend responde `202` siempre y no envía otro enlace mientras dure su tiempo de espera.

### Alcance y operaciones pendientes

La aplicación ya no guarda datos de negocio en memoria: todas las pantallas consumen el contrato. Cuando una operación todavía no existe, el backend responde `404 NOT_FOUND` y la pantalla muestra un aviso de servicio pendiente (`PendingService`) con la operación que falta, en lugar de un error. Cuando el backend la publique, la pantalla funciona sin cambios.

Esta entrega incluye la creación de asignaciones: `GET /schedules` ahora entrega, para cada día, el ID de su asociación `microroute_schedule`, que el formulario envía como `microrouteScheduleId` a `POST /assignments`. `GET/POST/PATCH/DELETE /schedules`, `GET/POST /assignments` y `GET /assignments/me` están implementados; **Gestión de operación**, **Mi recorrido** y los horarios de **Rutas** usan datos reales.

**Gestión de operación:**

- **Conductor:** el nombre sale de `GET /users?userRole=DRIVER`, que solo puede consultar `ADMIN`. El jefe de operaciones ve `Conductor` y el final del id de la cuenta, igual que en Gestión de personal.
- **Nueva asignación:** al elegir conductor, fecha y horario se consulta su disponibilidad. Si ninguna ventana disponible cubre todo el horario (la misma regla del backend), se avisa y no se permite guardar. La disponibilidad de los integrantes de la cuadrilla y la ocupación del vehículo las verifica el backend al guardar (`409`).
- **Acciones por fila:** **Ver** muestra la orden de trabajo (conductor, vehículo, cuadrilla, ruta y barrios) y el historial de cambios. Con permiso de gestión, **Iniciar**, **Finalizar** y **Cancelar** siguen las transiciones del backend (`SCHEDULED → IN_PROGRESS → COMPLETED`, y cancelar desde las dos primeras), con confirmación. Iniciar registra `startedAt` y finalizar `endedAt`.
- **Seguimiento en el mapa:** usa `GET /map-data`; si el servidor aún no publica esa operación, dibuja los trazados de las rutas como compatibilidad. El envío de posiciones GPS (`POST /assignments/{id}/positions`) sigue pendiente en el backend.

Siguen pendientes las posiciones de seguimiento. **Mi recorrido** todavía no dibuja la microrruta del conductor: `GET /map-data`, `/macrorutas` y `/microrutas` solo admiten `ADMIN` y `OP`; `GET /assignments/{id}/work-order` sí admite al conductor y trae la geometría.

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
