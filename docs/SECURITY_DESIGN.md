# Diseño de seguridad de VINTRA

## Estado

El contrato HTTP de autenticación y permisos de API v1 es normativo y está en
[`docs/openapi.yaml`](openapi.yaml). Este documento complementa ese contrato con
controles de implementación y despliegue; no define rutas, roles ni mecanismos
HTTP alternativos. Los handlers de sesión, cuentas y recuperación, junto con
los guards de autenticación y rol, ya están implementados; la verificación
integrada requiere una base de datos local disponible.

## Identidad y autenticación

- Flujo implementado: login con email/contraseña, Bearer JWT, refresh de un solo uso con rotación, cierre de sesión, cambio y recuperación de contraseña. El perfil activo de cuenta es la fuente de roles; la UI no asigna identidad ni autoridad.
- Guardar hashes de credenciales con algoritmo de derivación de contraseñas reconocido y parámetros vigentes al implementarlo; nunca texto plano ni cifrado reversible. La selección concreta se registra con fecha y justificación al aprobar autenticación.
- Definir parámetros criptográficos, expiración, revocación global y almacenamiento de tokens según política de seguridad; esos parámetros no autorizan cambiar la forma HTTP publicada.
- La v1 no define autenticación por cookies; no sustituir el Bearer JWT por cookies o proveedor externo sin versionar el contrato y coordinar la migración de clientes.
- No incluir credenciales/tokens en rutas o query strings de API, logs, capturas de CI ni mensajes de error. Los enlaces de recuperación llevan el token de un solo uso en el fragmento del frontend; la pantalla debe limpiarlo del historial después de leerlo.

## Autorización

- Guard por defecto para endpoints de negocio; excepciones públicas explícitas solo para liveness/readiness u operaciones aprobadas.
- Aplicar en cada operación el allowlist `x-vintra-roles` de OpenAPI y validar que el rol esté vigente y asociado al actor. No confiar en controles solo del frontend.
- Separar autenticación (quién es) de autorización (qué puede hacer).
- Los únicos roles v1 son `ADMIN`, `OP` y `DRIVER`; `CITIZEN` no existe en el contrato. Las operaciones de conductor deben autorizar y filtrar los recursos propios según la matriz de OpenAPI.
- Las consultas de auditoría y datos personales requieren permiso mínimo. Evitar que un rol pueda elevar sus propios permisos.

## Validación y protección de API

- Usar DTOs con validación de esquema, límite de tamaño configurado y rechazo de campos inesperados en comandos.
- Normalizar identificadores antes de búsquedas/unicidad. Usar parámetros del driver/ORM, nunca SQL construido por concatenación.
- Aplicar transacciones y bloqueos de recursos compartidos en asignaciones para serializar las comprobaciones de conflictos (#93).
  El DDL exige `scheduled_end_at >= scheduled_start_at` y limita la unicidad de una misma programación/hora inicial
  a asignaciones activas `SCHEDULED`/`IN_PROGRESS` (migraciones 017 y 040). El servicio exige que el fin sea
  posterior al inicio y valida los demás solapamientos; PostgreSQL no declara una exclusión temporal para ellos.
- Configurar CORS desde variable validada por entorno con lista explícita de orígenes; no usar `*` junto con credenciales ni mantener URLs fijas en el código.
- TLS en tránsito en entornos expuestos. Requerir HTTPS para cookies/credenciales; confirmar terminación TLS en infraestructura antes de desplegar.
- Limitar abuso por endpoint/auth y aplicar rate limiting cuando el perfil de exposición lo defina; parámetros configurables, no umbrales inventados.
- Respuestas de error no revelan existencia de credenciales, stack traces, consultas, archivos o configuración sensible.

## Secretos y configuración

- Secretos en secret manager/variables protegidas del entorno (GitHub Secrets para CI/deploy); no en repositorio, Dockerfile, compose versionado, `.env.example`, documentación o historial Git.
- `.env.example` muestra únicamente nombres y marcadores como `<configurar-localmente>` sin claves válidas o contraseñas predeterminadas.
- Validar al iniciar la app variables obligatorias y formato. Evitar fallback silencioso a credenciales o endpoints de desarrollo en builds productivos.
- Rotar y revocar secretos al sospechar exposición. Limitar el alcance de credenciales de DB y despliegue; separar staging y producción.
- No exponer secretos en logs de `docker compose config`, workflows ni comandos copiables.
- El correo de recuperación usa Gmail SMTP (`smtp.gmail.com`, puerto 587 con STARTTLS). Configurar `SMTP_USER=systemsvintra@gmail.com` y una contraseña de aplicación en `SMTP_APP_PASSWORD`; no usar la contraseña normal de Google ni incluir la clave en el repositorio.
- La cuenta de Google debe tener verificación en dos pasos habilitada para crear una contraseña de aplicación. `SMTP_FROM` debe ser esa cuenta o un alias que Gmail permita enviar.
- `FRONTEND_PUBLIC_URL` debe apuntar a la URL pública del frontend de ese entorno para que los enlaces de restablecimiento abran la aplicación correcta.
- `AUTH_PASSWORD_RESET_TOKEN_TTL_MINUTES` y `AUTH_PASSWORD_RESET_COOLDOWN_SECONDS` controlan el vencimiento y la frecuencia de emisión de enlaces; el endpoint responde `202` sin esperar el envío para no revelar si el correo existe por el tiempo de respuesta.

## Datos, privacidad y auditoría

- Recoger solo datos personales que una HU requiera; definir finalidad, acceso, conservación, anonimización y eliminación con responsables antes del esquema final.
- Enmascarar identificadores sensibles en logs; restringir backup y acceso a la base.
- Registrar cambios importantes de asignación con actor, fecha, acción y antes/después (#84). Proteger auditoría contra edición/eliminación por rutas normales de negocio.
- Definir también quién consulta auditoría y cuánto se conserva; no inferir periodos.
- Usar datos semilla ficticios y no productivos; impedir credenciales/usuarios de prueba en el despliegue real.

## Dependencias y cadena de suministro

- Bloquear versiones con lockfile y usar instalación reproducible (`npm ci` si el backend se confirma en Node/NestJS).
- Actualizar dependencias en cambios revisables; revisar alertas de seguridad y registrar excepciones.
- No descargar ejecutables no fijados ni ejecutar scripts remotos sin revisión.
- Proteger permisos de workflows por mínimo privilegio; no conceder escritura al job que solo prueba/lint.

## SonarQube, CI y manejo de incidentes

La PR #47 actualiza el análisis Sonar del backend a Node/NestJS y usa un token de Sonar. El token debe guardarse como secreto, no como variable de texto ni imprimirse. El workflow debe analizar el directorio backend correcto, recibir el reporte de cobertura real y aplicar quality gate. Mantener exclusiones mínimas y justificadas; no excluir fuentes para reducir hallazgos.

SonarQube complementa pruebas, revisiones y dependabot/escaneo de dependencias; no confirma autorización correcta ni protección operativa por sí solo. Issue #69 aún debe integrar compilación, lint y pruebas al CI. Ante credenciales expuestas: revocar/rotar, determinar alcance, limpiar exposición futura y documentar incidente conforme proceso institucional.

## Despliegue y operación

- Los workflows de staging y producción usan SSH para actualizar el repositorio y ejecutar Docker Compose. La configuración efectiva del VPS requiere validación (#90). Aplicar permisos mínimos a usuario de despliegue, llaves dedicadas, almacenamiento restringido y rotación.
- No exponer PostgreSQL directamente a internet; restringir red/firewall a los componentes que lo requieren.
- Separar configuración/secretos por entorno. Cambios de esquema y despliegues con copia de respaldo verificada y rollback documentado.
- Logs estructurados, health separado del estado DB, alertas sin datos sensibles y procedimiento de respuesta.

## Alineación con el diccionario de BD

El diccionario compartido por BD propone estos controles de almacenamiento:

- `user_account.pwd_hash` con Argon2id. La contraseña nunca se guarda en claro. Los parámetros de coste deben definirse mediante una política de seguridad revisada, no con valores improvisados en el código.
- `session.token_hash` y `password_reset_token.token_hash` como SHA-256 hexadecimal; el token en claro no se persiste. El diseño propone revocación/vencimiento de sesiones y token de restablecimiento de un solo uso. Aún deben definirse generación de entropía, vencimientos, revocación global y canales de entrega.
- `failed_attempts` y `locked_until` permiten registrar intentos fallidos y bloqueos. Umbrales, duración y respuesta anti enumeración deben aprobarse y configurarse sin valores hardcodeados.
- `user_account` contiene documento de identidad y se enlaza a `user_data` con nombre, correo y teléfono. Son datos personales: aplicar minimización, permisos por rol, protección en logs, política de conservación y acceso restringido.
- El contrato v1 permite `ADMIN`, `OP` y `DRIVER`; el esquema y las PR de autenticación deben provisionar esos roles conforme a `x-vintra-roles`. No agregar `CITIZEN` ni permisos que no aparezcan en OpenAPI.
- `audit_log` es append-only según la propuesta. Los campos JSON no deben incluir credenciales, hashes ni información personal innecesaria. Su `entity_id` polimórfico y `actor` textual no tienen FK formal, por lo que se debe revisar integridad y atribución con BD.

La hoja propone almacenamiento y campos, pero no define expiraciones, canales de entrega, revocación global ni parámetros operativos. El protocolo HTTP, Bearer JWT, recuperación y autorización por operación ya están definidos por OpenAPI v1; los detalles de almacenamiento y seguridad de despliegue se concretan en #54/#70/#71 sin cambiar ese contrato.

## Lista de verificación para aceptar el diseño

1. Alcance/actores y datos personales definidos (#53, #55).
2. Implementar y verificar autenticación y matriz de permisos v1 (#70, #71) conforme a OpenAPI.
3. Variables obligatorias sin valores secretos por defecto y `.env.example` inocuo.
4. CORS, TLS, errores, validación y límites definidos por entorno/política.
5. Migraciones con FKs, restricciones e índices aprobados.
6. Auditoría para mutaciones sensibles y control de acceso a su lectura.
7. CI/Sonar con secretos protegidos, cobertura real, quality gate y logs limpios (#69).
8. Plan de staging, respaldo y rollback revisado (#90).

## Fuentes y pendientes

Issues #54, #58, #69–#71, #84, #90, #93; PR #47 (Sonar/compose/health); `docs/SONARQUBE.md`, `docs/infraestructura/VPS.md`, `CONTRIBUTING.md`. Las dos últimas guías contienen referencias antiguas o incompletas: deben alinearse con la integración final antes de usarlas como runbook operativo.
