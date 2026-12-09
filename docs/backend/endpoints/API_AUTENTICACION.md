# Autenticación

## Estado del módulo

`AuthController` y `AuthService` implementan las operaciones de autenticación
publicadas en [OpenAPI](../../openapi.yaml). La lista incluye lectura de sesión,
rotación/revocación de tokens y recuperación de contraseña; `PATCH /auth/password`
requiere una sesión autenticada.

| Método | Ruta | Acceso del contrato | Propósito | Runtime |
| --- | --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Público | Autenticar con correo y contraseña; devolver tokens y cuenta. | Implementado |
| GET | `/api/v1/auth/me` | ADMIN, OP, DRIVER | Obtener la cuenta autenticada y sus roles. | Implementado |
| POST | `/api/v1/auth/refresh` | Público; refresh token en el body | Rotar el par de tokens. | Implementado |
| POST | `/api/v1/auth/logout` | ADMIN, OP, DRIVER | Revocar la sesión autenticada. | Implementado |
| POST | `/api/v1/auth/password-reset-requests` | Público | Solicitar restablecimiento sin revelar si el correo existe. | Implementado |
| POST | `/api/v1/auth/password-resets` | Público | Cambiar la contraseña con un token de un solo uso. | Implementado |
| PATCH | `/api/v1/auth/password` | ADMIN, OP, DRIVER | Cambiar la contraseña con la contraseña actual. | Implementado |

## Datos y reglas contractuales

- `login` requiere `email` y `password`; no acepta un rol elegido por el cliente.
- `refresh` requiere `refreshToken`; al rotarlo, el token presentado deja de ser
  válido.
- `password-reset-requests` requiere `email` y responde `202` de forma genérica
  tanto si la cuenta existe como si no.
- `password-resets` requiere `token` y `newPassword`. La contraseña debe tener
  entre 8 y 128 caracteres e incluir mayúscula, minúscula, número y símbolo.
- `PATCH /auth/password` requiere `currentPassword` y `newPassword`; invalida las
  sesiones anteriores al cambiar la credencial.
- Los roles proceden de los perfiles de la cuenta y solo pueden ser `ADMIN`,
  `OP` o `DRIVER`.
- Las solicitudes protegidas usan `Authorization: Bearer <JWT>`.

Los esquemas completos, códigos HTTP y respuestas están definidos en
[OpenAPI](../../openapi.yaml). Los errores de negocio usan el envelope común de
[API_SPECIFICATION.md](../../API_SPECIFICATION.md): `statusCode`, `code`,
`message`, `details` y `requestId`.

## Implementación

Los handlers de la tabla existen en el backend. La marca de runtime no sustituye
la verificación de seguridad, reglas de negocio ni conformidad con cada schema;
los tests unitarios y e2e del backend cubren estos flujos.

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
- Las pruebas específicas de autenticación y recuperación están en
  `backend/src/auth/` y `backend/src/users/services/`; las pruebas integrales se
  ejecutan en el workflow Backend CI.
