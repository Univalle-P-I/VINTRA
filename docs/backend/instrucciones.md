# Instrucciones para preparar y ejecutar el backend de VINTRA

## 1. Objetivo

Esta guía explica cómo preparar el entorno de desarrollo, configurar las variables de entorno, iniciar PostgreSQL y ejecutar el backend de VINTRA desde un equipo nuevo.

## 2. Requisitos previos

Antes de comenzar, se necesitan las siguientes herramientas:

- **Node.js 24:** versión utilizada por el Dockerfile del backend y por el flujo de integración continua.
- **npm:** administrador de paquetes incluido con Node.js.
- **Docker Desktop:** para ejecutar PostgreSQL mediante Docker Compose.
- **Git:** para descargar el repositorio.
- **Visual Studio Code u otro editor:** para consultar y modificar los archivos del proyecto.

Se recomienda comprobar las instalaciones desde una terminal:

```cmd
node --version
npm --version
docker --version
docker compose version
git --version
```

## 3. Obtener el proyecto

Si todavía no se tiene el repositorio, clonarlo con:

```cmd
git clone https://github.com/Univalle-P-I/VINTRA.git
```

Entrar en la carpeta del proyecto:

```cmd
cd VINTRA
```

Si el repositorio ya está descargado, abrir una terminal en su carpeta raíz.

## 4. Configurar las variables de entorno

Desde la raíz del repositorio, crear el archivo `.env` a partir del ejemplo:

```cmd
copy .env.example .env
```

El archivo contiene las siguientes variables de referencia:

| Variable | Valor de referencia | Descripción |
|---|---|---|
| `POSTGRES_DB` | `vintra` | Nombre de la base de datos |
| `POSTGRES_USER` | `vintra_user` | Usuario de PostgreSQL |
| `POSTGRES_PASSWORD` | `vintra_password` | Contraseña de PostgreSQL |
| `POSTGRES_PORT` | `5433` | Puerto publicado en el equipo |
| `DB_HOST` | `localhost` | Dirección de PostgreSQL para ejecución local |
| `DB_PORT` | `5433` | Puerto de conexión local |
| `PORT` | `3002` | Puerto del backend |
| `CORS_ORIGIN` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174` | Lista de orígenes permitidos para solicitudes del frontend, separados por comas |
| `VITE_API_URL` | `http://localhost:3002` | Dirección de la API para el frontend |

Los valores del archivo `.env.example` son valores de referencia para desarrollo. En otros entornos deben utilizarse las credenciales y configuraciones correspondientes.

**Importante:** no compartir ni subir el archivo `.env` al repositorio, ya que puede contener credenciales.

## 5. Iniciar PostgreSQL

Desde la raíz del repositorio, ejecutar:

```cmd
docker compose up -d database
```

Este comando inicia el servicio PostgreSQL 16 definido en `docker-compose.yml`.

Comprobar el estado del contenedor:

```cmd
docker compose ps
```

Para consultar los registros del servicio:

```cmd
docker compose logs database
```

La configuración utiliza el puerto 5433 del equipo y el puerto 5432 dentro del contenedor.

## 6. Instalar las dependencias del backend

Desde la raíz del repositorio, ingresar a la carpeta del backend:

```cmd
cd backend
```

Instalar las dependencias definidas en `package-lock.json`:

```cmd
npm ci
```

Este comando instala las dependencias necesarias para ejecutar, compilar y probar el backend.

## 7. Ejecutar el backend en desarrollo

Iniciar el servidor:

```cmd
npm run start:dev
```

La API estará disponible en:

```text
http://localhost:3002
```

El modo de desarrollo utiliza la opción `--watch`, por lo que reinicia el servidor cuando detecta cambios en el código.

## 8. Comprobar el funcionamiento

Abrir otra terminal y ejecutar:

```cmd
curl http://localhost:3002/health
```

Este endpoint permite comprobar que el backend responde.

Para comprobar la conexión con PostgreSQL:

```cmd
curl http://localhost:3002/health/db
```

La segunda comprobación requiere que PostgreSQL esté iniciado y que las variables de conexión sean correctas.

También se pueden realizar estas comprobaciones desde PowerShell:

```powershell
Invoke-RestMethod http://localhost:3002/health
Invoke-RestMethod http://localhost:3002/health/db
```

## 9. Ejecutar pruebas y validaciones

Desde la carpeta `backend`, están disponibles los siguientes comandos:

**Pruebas unitarias:**

```cmd
npm test -- --runInBand --testPathIgnorePatterns=e2e-spec
```

**Pruebas de integración:**

```cmd
npm run test:e2e -- --runInBand
```

Las pruebas de integración requieren que PostgreSQL esté disponible y correctamente configurado.

**Cobertura de pruebas:**

```cmd
npm run test:cov
```

**Compilación del backend:**

```cmd
npm run build
```

**Análisis estático del código:**

```cmd
npm run lint
```

Estos comandos permiten comprobar el estado del proyecto. No se debe afirmar que las pruebas fueron satisfactorias sin ejecutarlas y verificar sus resultados.

## 10. Detener los servicios

Para detener el backend en desarrollo, utilizar:

```text
Ctrl + C
```

Para detener PostgreSQL desde la raíz del repositorio:

```cmd
docker compose stop database
```

Este comando detiene el contenedor sin eliminar el volumen de datos.

## 11. Consideraciones importantes

- El backend utiliza NestJS y TypeORM para la persistencia.
- La conexión a PostgreSQL se configura mediante variables de entorno.
- La configuración actual tiene `synchronize: false`; por tanto, iniciar PostgreSQL no significa que todas las tablas del modelo estén creadas.
- No se debe asumir que las migraciones o el esquema físico están implementados sin verificar su estado.
- El archivo `backend/README.md` contiene una referencia resumida de la ejecución local.
- Para iniciar todos los servicios mediante Docker Compose se debe revisar también la configuración de la variable `IP` y los puertos definidos en el archivo `.env`.

## 12. Referencias

Las siguientes rutas se indican tomando como punto de partida la raíz del repositorio:

- `backend/README.md`
- `backend/package.json`
- `backend/Dockerfile`
- `backend/src/app.module.ts`
- `.env.example`
- `docker-compose.yml`
- `docs/backend/GUIA_DE_PRUEBAS.md`
- `docs/backend/DATABASE_MAPPING.md`
