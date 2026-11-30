# GUÍA DE PRUEBAS DEL BACKEND – VINTRA

## 1. Objetivo

Esta guía describe los procedimientos para preparar el entorno y ejecutar las pruebas del backend del proyecto VINTRA, desarrollado con NestJS y PostgreSQL.

Se documentan las pruebas unitarias, las pruebas de extremo a extremo (E2E), la generación de cobertura, la compilación y las verificaciones de código disponibles.

## 2. Requisitos previos

Para ejecutar las pruebas se requiere:

- Node.js y npm.
- Docker Desktop con Docker Compose.
- PostgreSQL 16, mediante el servicio definido en `docker-compose.yml`.
- Dependencias del backend instaladas mediante `npm ci`.

La configuración de dependencias y pruebas se encuentra en:

- `backend/package.json`
- `backend/jest.config.ts`
- `backend/test/jest-e2e.json`

## 3. Preparación del entorno

### 3.1. Configurar las variables de entorno

Desde la raíz del repositorio, crear el archivo `.env` a partir del ejemplo:

```cmd
copy .env.example .env
```

Las variables principales son:

| Variable | Valor de referencia |
|---|---|
| POSTGRES_DB | vintra |
| POSTGRES_USER | vintra_user |
| POSTGRES_PASSWORD | vintra_password |
| POSTGRES_PORT | 5433 |
| DB_HOST | localhost |
| DB_PORT | 5433 |
| PORT | 3002 |

La contraseña del archivo de ejemplo debe reemplazarse por una contraseña segura en entornos reales.

### 3.2. Iniciar PostgreSQL

Desde la raíz del repositorio ejecutar:

```cmd
docker compose up -d postgres
```

Comprobar el estado del servicio:

```cmd
docker compose ps
```

Para consultar los registros del contenedor:

```cmd
docker compose logs postgres
```

El servicio utiliza PostgreSQL 16 y conserva sus datos mediante el volumen `postgres_data`.

### 3.3. Instalar las dependencias

Entrar en la carpeta del backend:

```cmd
cd backend
```

Instalar las dependencias:

```cmd
npm ci
```

Este procedimiento utiliza las versiones definidas en el archivo de bloqueo `package-lock.json`.

## 4. Pruebas unitarias

Las pruebas unitarias están configuradas con Jest y ts-jest.

Se identificaron cinco archivos de pruebas:

| Archivo | Comprobación |
|---|---|
| `src/app.controller.spec.ts` | Respuesta del controlador principal. |
| `src/app.module.spec.ts` | Configuración de conexión PostgreSQL. |
| `src/health.controller.spec.ts` | Estado de la API y comportamiento del controlador de salud de la base de datos. |
| `src/main.spec.ts` | Configuración CORS y validación del puerto. |
| `src/rutas/rutas.module.spec.ts` | Resolución de controladores y servicios del módulo de rutas con repositorios simulados. |

Para ejecutar exclusivamente las pruebas unitarias, excluyendo el archivo E2E:

```cmd
npm test -- --runInBand --testPathIgnorePatterns=e2e-spec
```

Este comando permite ejecutar las pruebas unitarias sin depender de una conexión real a PostgreSQL.

## 5. Pruebas de extremo a extremo (E2E)

Las pruebas E2E están ubicadas en:

`backend/test/app.e2e-spec.ts`

Su configuración se encuentra en:

`backend/test/jest-e2e.json`

Estas pruebas verifican el comportamiento de la aplicación mediante solicitudes HTTP.

| Endpoint | Resultado esperado |
|---|---|
| GET `/` | HTTP 200 y respuesta `Hello World!`. |
| GET `/health` | HTTP 200 y estado `ok` del backend. |
| GET `/health/db` | HTTP 200, base de datos conectada y fecha de consulta. |

### Requisitos

Antes de ejecutar las pruebas E2E:

1. PostgreSQL debe estar iniciado.
2. Las variables de conexión deben estar configuradas.
3. El backend debe poder establecer conexión con PostgreSQL.

Cuando se ejecuta el backend desde Windows, fuera de Docker, la configuración de referencia es `localhost:5433`.

### Ejecutar las pruebas

Desde la carpeta `backend`:

```cmd
npm run test:e2e -- --runInBand
```

La opción `--runInBand` ejecuta las pruebas en un solo proceso.

## 6. Pruebas de cobertura

Para ejecutar las pruebas y generar el informe de cobertura:

```cmd
npm run test:cov
```

La configuración establece que los resultados se almacenan en:

`backend/coverage`

La cobertura contempla los archivos TypeScript definidos en `jest.config.ts`.

**Importante:** el comando general de cobertura utiliza la configuración principal de Jest, cuya expresión también puede reconocer el archivo E2E. Por tanto, debe contarse con PostgreSQL disponible para ejecutar la suite completa.

## 7. Validación del código

### 7.1. Análisis estático

Para ejecutar el análisis de código:

```cmd
npm run lint
```

Este comando utiliza Oxlint sobre las carpetas `src/` y `test/`.

### 7.2. Compilación

Para comprobar que el backend compila:

```cmd
npm run build
```

El comando utiliza Nest CLI para generar la compilación del proyecto.

## 8. Ejecución de la API en desarrollo

Para iniciar el backend desde la carpeta `backend`:

```cmd
npm run start:dev
```

La API utiliza como puerto predeterminado el 3002.

Dirección local:

`http://localhost:3002`

Se pueden comprobar los endpoints de salud desde PowerShell:

```powershell
Invoke-RestMethod http://localhost:3002/health
Invoke-RestMethod http://localhost:3002/health/db
```

## 9. Relación de comandos

| Comando | Propósito |
|---|---|
| `npm test -- --runInBand --testPathIgnorePatterns=e2e-spec` | Ejecutar pruebas unitarias. |
| `npm run test:e2e -- --runInBand` | Ejecutar pruebas E2E. |
| `npm run test:cov` | Generar informe de cobertura. |
| `npm run lint` | Analizar el código fuente. |
| `npm run build` | Compilar el backend. |
| `npm run start:dev` | Iniciar el servidor en desarrollo. |

## 10. Consideraciones y alcance actual

- Las pruebas unitarias utilizan simulaciones para comprobar componentes y configuraciones específicas.
- Las pruebas E2E verifican respuestas HTTP y una consulta real a PostgreSQL.
- La disponibilidad de PostgreSQL es necesaria para las pruebas que cargan la aplicación completa y consultan la base de datos.
- La configuración de TypeORM establece `synchronize: false`; por tanto, no debe asumirse que las tablas se crean automáticamente al iniciar el backend.
- La existencia de los archivos de prueba y de los comandos no demuestra por sí sola que las pruebas hayan sido ejecutadas satisfactoriamente.
- Los resultados de ejecución deben registrarse una vez realizadas las verificaciones correspondientes.

## 11. Archivos de referencia

- `backend/package.json`
- `backend/jest.config.ts`
- `backend/test/jest-e2e.json`
- `backend/test/app.e2e-spec.ts`
- `backend/src/app.controller.spec.ts`
- `backend/src/app.module.spec.ts`
- `backend/src/health.controller.spec.ts`
- `backend/src/main.spec.ts`
- `backend/src/rutas/rutas.module.spec.ts`
- `.env.example`
- `docker-compose.yml`
- `backend/README.md`
