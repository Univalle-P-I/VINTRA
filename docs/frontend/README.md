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

Los registros de flota, personal, rutas y recorridos todavía se mantienen en el estado local (`store.tsx`) y no tienen persistencia; su conexión con la API se hace en PR posteriores.

## Ejecución y validación

Sigue el [README raíz](../../README.md#ejecutar-frontend-y-api-en-modo-desarrollo) para preparar `.env`, PostgreSQL y el origen CORS de desarrollo. Desde `frontend/`:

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
