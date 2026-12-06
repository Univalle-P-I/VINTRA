# Autenticación

## Estado del módulo

El contrato de autenticación v1 está aprobado y descrito en
[OpenAPI](../../openapi.yaml). `POST /auth/login` ya tiene handler y
`AuthService.authenticate`; las demás operaciones siguen **pendientes de
runtime**: sus métodos de `AuthService` son esqueletos. La existencia de
guards JWT no implementa por sí sola la renovación o el cierre de sesión.

| Método | Ruta | Acceso del contrato | Propósito | Runtime |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Público | Autenticar con correo y contraseña; devolver tokens y cuenta. | Implementado; prueba e2e pendiente |
| GET | `/api/v1/auth/me` | ADMIN, OP, DRIVER | Obtener la cuenta autenticada y sus roles. | Pendiente |
| POST | `/api/v1/auth/refresh` | Público; refresh token en el body | Rotar el par de tokens. | Pendiente |
| POST | `/api/v1/auth/logout` | ADMIN, OP, DRIVER | Revocar la sesión autenticada. | Pendiente |
| POST | `/api/v1/auth/password-reset-requests` | Público | Solicitar restablecimiento sin revelar si el correo existe. | Pendiente |
| POST | `/api/v1/auth/password-resets` | Público | Cambiar la contraseña con un token de un solo uso. | Pendiente |

## Datos y reglas contractuales

- `login` requiere `email` y `password`; no acepta un rol elegido por el cliente.
- `refresh` requiere `refreshToken`; al rotarlo, el token presentado deja de ser
  válido.
- `password-reset-requests` requiere `email` y responde `202` de forma genérica
  tanto si la cuenta existe como si no.
- `password-resets` requiere `token` y `newPassword`. La contraseña debe tener
  entre 8 y 128 caracteres e incluir mayúscula, minúscula, número y símbolo.
- Los roles proceden de los perfiles de la cuenta y solo pueden ser `ADMIN`,
  `OP` o `DRIVER`.
- Las solicitudes protegidas usan `Authorization: Bearer <JWT>`.

Los esquemas completos, códigos HTTP y respuestas están definidos en
[OpenAPI](../../openapi.yaml). Los errores de negocio usan el envelope común de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md): `statusCode`, `code`,
`message`, `details` y `requestId`.

## Implementación

No se deben describir login, logout, refresh ni recuperación como funcionales
hasta que existan handlers y pruebas de integración que cumplan el contrato
aprobado. Los DTO o servicios parciales no hacen que esas rutas estén
disponibles.

### Login (VIN-019, #71)

- `POST /auth/login` valida correo y contraseña (Argon2id). Cualquier fallo
  (correo inexistente, contraseña incorrecta, cuenta inactiva, bloqueada o sin
  perfil activo) responde `401`; el filtro global lo mapea a
  `AUTHENTICATION_REQUIRED`, sin revelar si la cuenta existe.
- Tras `AUTH_MAX_FAILED_ATTEMPTS` intentos fallidos (por defecto 5) la cuenta
  se bloquea `AUTH_LOCK_MINUTES` minutos (por defecto 15) mediante
  `failed_attempts` y `locked_until`.
- Se crea una fila en `session` con el SHA-256 del refresh token; el token en
  claro solo se devuelve en la respuesta. Vence a los
  `AUTH_REFRESH_TOKEN_TTL_DAYS` días (por defecto 7).
- El access token JWT incluye `sub`, `email`, `roles` y `sid` (id de sesión).
- Pendiente: prueba e2e contra PostgreSQL, `me`, `refresh`, `logout` y
  recuperación de contraseña.
