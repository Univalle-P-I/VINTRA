# VINTRA API

API REST base con NestJS. `GET /health` confirma que responde el backend y `GET /health/db` ejecuta una consulta real a PostgreSQL.

## Ejecución local

Desde la raíz del repositorio, copia `.env.example` a `.env` y arranca PostgreSQL:

```powershell
docker compose up -d database
cd backend
npm ci
$env:CORS_ORIGIN = 'http://localhost:5173,http://127.0.0.1:5173'
npm run start:dev
```

La API escucha en `http://localhost:3002`. Comprueba el servicio y la base de datos con:

```powershell
Invoke-RestMethod http://localhost:3002/health
Invoke-RestMethod http://localhost:3002/health/db
```

## JWT

Las rutas requieren un bearer token JWT por defecto. Las rutas públicas se marcan
con `@Public()`; por ejemplo, el controlador de health. Para leer la identidad
validada dentro de un controlador, usa `@CurrentUser() user: AuthenticatedUser`.
`@Roles(...)` permite restringir una ruta a uno o más roles. Los tokens de acceso
se firman con HS256 y duran 15 minutos por defecto; configura `JWT_SECRET` con un
secreto aleatorio de al menos 32 caracteres y opcionalmente
`JWT_ACCESS_TOKEN_TTL` en formato como `15m` o `1h`.

Al validar un bearer token, la estrategia comprueba su firma, expiración, subject,
roles y `sid`; después consulta la sesión y la cuenta en PostgreSQL. Rechaza
sesiones vencidas o revocadas, cuentas inactivas y cuentas sin perfiles activos,
y obtiene los roles actuales desde esos perfiles.

`POST /api/v1/auth/login` verifica las credenciales y el estado de la cuenta,
aplica el bloqueo por intentos fallidos y crea una sesión con un refresh token
almacenado como hash. `POST /api/v1/auth/refresh` rota ese token y emite un nuevo
access token. `POST /api/v1/auth/logout` revoca la sesión autenticada; desde ese
momento sus access tokens dejan de pasar la estrategia y el refresh token no
puede renovarla.

## Validación

```powershell
npm test -- --runInBand
npm run build
```
