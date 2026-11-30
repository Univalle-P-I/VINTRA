# Especificación de API de VINTRA

**Versión del contrato:** 1.0.0 · **OpenAPI:** [`openapi.yaml`](./openapi.yaml) · **Issue:** [#66](https://github.com/Univalle-P-I/VINTRA/issues/66)

## Contrato común

Estas convenciones técnicas quedan implementadas en el backend. Las operaciones marcadas `proposed` en OpenAPI siguen siendo ejemplos de diseño y no endpoints disponibles. El contrato no decide reglas de negocio que pertenecen a otros tickets.

| Tema | Regla común |
| --- | --- |
| Versionado | Las rutas de negocio usan `/api/v1`, aplicado una vez como prefijo global en NestJS. Cambios incompatibles requieren `/api/v2` y periodo de migración. |
| Health | `GET /health` y `GET /health/db` permanecen públicos y fuera de `/api/v1`; sus respuestas actuales son contratos independientes para la infraestructura. |
| Transporte | JSON UTF-8 sobre HTTPS en producción. Las propiedades públicas usan `camelCase`; no se exponen nombres SQL ni estructuras internas del ORM como contrato nuevo. |
| Identificadores | Los recursos persistidos usan UUID. Un UUID mal formado produce `400`; un UUID válido sin recurso visible produce `404`. |
| Validación | DTOs transforman entradas explícitamente, permiten solo campos declarados y rechazan propiedades desconocidas. Los errores de validación y parámetros inválidos usan `400`. |
| Autenticación | Las operaciones de negocio requieren Bearer JWT; `/health` y `/health/db` son las excepciones públicas. Roles y permisos por operación se especifican solo cuando los tickets de autorización (#70/#71) los confirmen. |
| Paginación | Los endpoints actuales que listan personal y cuadrillas no están paginados. No se deben enviar `page`/`limit` hasta que el endpoint declare ese soporte en OpenAPI; el formato se decide por recurso antes de implementarlo. |
| Fechas | Instantes se serializan como ISO 8601 con zona explícita; las fechas operativas usan `YYYY-MM-DD` sin conversión que cambie el día. Reglas horarias de negocio siguen sujetas a sus tickets. |

La especificación OpenAPI se versiona como `1.0.0` y es la fuente canónica para las rutas y payloads. La confirmación de que Frontend puede consumirla sigue pendiente: debe registrarse en el issue #66 antes de marcar completo ese criterio.

## Formato de errores

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "La solicitud contiene campos no válidos.",
  "details": [{"field": "capacity", "reason": "Debe cumplir la unidad y el rango aprobados."}],
  "requestId": "8ac88c08-39a9-4cbb-88e1-7941a2b8b420"
}
```

`details` siempre es una lista y puede estar vacía. No incluye SQL, stack traces, secretos ni datos personales. Los códigos estables son `VALIDATION_ERROR`, `AUTHENTICATION_REQUIRED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `REQUEST_ERROR` e `INTERNAL_ERROR`. `400`, `401`, `403`, `404` y `409` conservan su significado HTTP; excepciones no controladas se responden como `500` con mensaje genérico.

El backend genera un UUID `requestId` por error. Acepta un `X-Request-Id` entrante solo si cumple `^[A-Za-z0-9._-]{1,128}$`; en caso contrario genera uno nuevo. Devuelve el identificador en el cuerpo y en la cabecera `X-Request-Id`. CORS permite `Authorization` y `X-Request-Id` y expone esta última cabecera al frontend.

## Health checks

### `GET /health`

Comprueba que el proceso responde. No requiere autenticación si el entorno necesita health checks del orquestador; la política de exposición debe confirmarse. No consulta ni revela datos de la DB.

Respuesta `200`:

```json
{"status":"ok","service":"vintra-backend"}
```

### `GET /health/db`

Comprueba disponibilidad de la conexión PostgreSQL para readiness. No muestra host, nombre de base, usuario ni error técnico.

Respuesta `200`: `{"status":"ok","database":"connected","time":"fecha-ISO-8601"}`.
Respuesta `500`: `{"status":"error","database":"disconnected"}`.

Estos formatos corresponden al controlador actual. El chequeo de DB se mantiene separado del liveness; no se cambia a `503` porque la infraestructura consume el `500` y el cuerpo definidos aquí.

## Autenticación y conexión con Frontend

El backend valida Bearer JWT en rutas de negocio mediante el guard existente. Este contrato no agrega endpoints de inicio, renovación o recuperación de sesión: su flujo y permisos por rol siguen sujetos a #54, #70 y #71. El OpenAPI distingue esas operaciones futuras como `proposed`.

Frontend configura `VITE_API_URL` con el origen del backend (por ejemplo, `http://localhost:3002`). Para negocio concatena `/api/v1` y la ruta documentada; el indicador de conexión sigue consultando `/health/db` sin prefijo. CORS permite `Authorization` y `X-Request-Id` desde el origen definido por `CORS_ORIGIN`, y expone `X-Request-Id` para correlacionar errores.

## Recursos candidatos del MVP

Ejemplo de esquema genérico para vehículos, que el issue #66 propone como ejemplo a validar:

### `GET /api/v1/vehicles`

Consulta vehículos; parámetros candidatos `status`, `type`, `cursor`/`page` definidos al aprobar paginación. Permiso sugerido: `vehicles:read` según #70.

`200`:

```json
{"items":[{"id":"veh_...","identifier":"...","type":"...","capacity":{"value":0,"unit":"..."},"status":"..."}],"page":{"nextCursor":null}}
```

Los valores `...` se reemplazan por campos/catálogos aprobados; `0` ilustra tipo numérico y no es valor válido de negocio.

### `POST /api/v1/vehicles`

Permiso sugerido: `vehicles:create`.

Request conceptual:

```json
{"identifier":"...","type":"...","capacity":{"value":1,"unit":"unidad-aprobada"}}
```

Validar campos requeridos, identificador duplicado, formato, tipo permitido, unidad y rango aprobado. Respuestas `201`, `400`, `401`, `403`, `409`.

### `GET /api/v1/vehicles/{vehicleId}`

Devuelve vehículo o `404`; no filtra información interna.

### `PATCH /api/v1/vehicles/{vehicleId}`

Actualiza campos expresamente permitidos. Proteger cambios de estado con reglas aprobadas. Respuestas `200`, `400`, `401`, `403`, `404`, `409`.

### `GET /api/v1/routes` y `POST /api/v1/routes`

Rutas de API candidatas. El diccionario de BD propone `macroroute` (nombre y geometría de área), `microroute` (macroruta, nombre y geometría de trayecto), `btura_neighborhood` (comuna, nombre y geometría) y relaciones de microruta con barrios/horarios. Los nombres HTTP, campos públicos, alcance GIS y operaciones CRUD se cierran con BD/producto en #54/#63/#66/#78/#79. Si se aprueba geometría, el contrato debe fijar SRID y formato; no aceptar coordenadas sin referencia espacial.

### `GET /api/v1/assignments` y `POST /api/v1/assignments`

`POST` es una operación transaccional. El diccionario de BD propone `microroute_id`, `crew_id`, `vehicle_id`, `assignment_status_id` y `scheduled_date`, con `started_at`/`ended_at` opcionales. El contrato final debe alinearse con esos campos aprobados y resolver cómo se selecciona el horario, porque `assignment` no incluye una referencia a `microroute_schedule`. La hoja propone una asignación única por microruta y fecha; confirmar que no bloquee el segundo viaje de HU11 antes de crear esa restricción. Respuestas candidatas: `201`, `400`, `401`, `403`, `404` y `409`.

Validaciones obligatorias una vez fijadas reglas: disponibilidad, compatibilidad, conflicto temporal, estado habilitado, referencias válidas y concurrencia. Una respuesta `409` debe identificar el conflicto con un código seguro y accionable. No permitir que dos solicitudes concurrentes creen la misma asignación incompatible; usar transacción y restricción/estrategia aprobada.

### `GET /api/v1/assignments/{assignmentId}`

Consulta asignación y estado autorizado. `404` si no existe o no puede exponerse según política de seguridad.

### Auditoría y órdenes

`GET /api/v1/assignments/{assignmentId}/history` y `GET /api/v1/work-orders/{id}` son candidatos sujetos a #84/#85 y autorización. No exponer historial a todo rol por defecto. Impresión de orden es P2 según issue #85, no parte del contrato inicial hasta priorización.

## Matriz preliminar de permisos

| Recurso/acción | Permiso candidato | Validación de acceso |
| --- | --- | --- |
| Consultar vehículos/rutas | `vehicles:read`, `routes:read` | Sesión/identidad y rol con acción autorizada |
| Crear/editar vehículos | `vehicles:create`, `vehicles:update` | Roles admin definidos por #70 |
| Consultar personal/cuadrillas | `staff:read`, `crews:read` | Minimizar campos personales |
| Crear/editar asignación | `assignments:create`, `assignments:update` | Actor autorizado y reglas transaccionales |
| Leer auditoría | `assignments:audit:read` | Solo roles aprobados; registrar acceso si política lo exige |

Esto es vocabulario de propuesta, no roles confirmados. El issue #70 define que en MVP solo se consideran roles administrativos; los roles públicos/de campo requieren aprobación de alcance.

## Códigos HTTP

| Código | Uso |
| --- | --- |
| `200` | Consulta o actualización exitosa |
| `201` | Recurso creado |
| `204` | Éxito sin cuerpo, solo si contrato lo requiere |
| `400` | JSON, parámetros o validación de dominio inválidos |
| `401` | Falta autenticación válida |
| `403` | Identidad sin permiso |
| `404` | Recurso inexistente/no visible |
| `409` | Duplicado o conflicto de estado/operación |
| Otros `4xx` | `REQUEST_ERROR` con el estado HTTP correspondiente |
| `500` | Error inesperado sin detalles internos |

Esta versión usa `400` para errores de entrada y validación; no usa `422`. Las respuestas de dependencias requieren un contrato por servicio antes de adoptar `503`.

## Validación, observabilidad y compatibilidad

- Validar en borde con DTO y repetir invariantes críticos en dominio/DB.
- `requestId` generado o propagado de forma segura para correlación.
- No registrar credenciales, tokens, documentos personales o payloads completos sensibles.
- OpenAPI debe incluir esquemas, ejemplos inocuos, códigos de error y seguridad por operación.
- Cambios aditivos compatibles dentro de versión; cambios que rompen clientes requieren migración/versionado anunciado.
- SonarQube revisa calidad del backend propuesto por PR #47; la cobertura debe importarse desde el pipeline y el quality gate bloquear PR según política aprobada. Sonar no valida que un contrato sea correcto ni sustituye pruebas.

## Alineación con el diccionario de BD

El diccionario compartido por el equipo de BD es una propuesta de esquema, no una API publicada. Estos nombres deben guiar el mapeo del backend cuando el modelo quede aprobado:

| Recurso | Campos propuestos en el modelo | Consideración para el contrato |
| --- | --- | --- |
| Vehículo | `plate`, `vehicle_type_id`, `vehicle_status_id`, `capacity_kg`, `capacity_yd3`, `is_active` | Validar unicidad de placa, unidades/rangos y catálogos con #64/#72. |
| Cuenta/perfil | `user_account`, `user_data`, `profile`, `user_role` | No publicar documentos, hashes ni datos personales en responses generales. Los endpoints de autenticación todavía requieren decisión. |
| Cuadrilla | `crew`, `crew_member`, conductor asociado | Acordar si los integrantes son cuentas o solo nombres y resolver perfiles/permisos de conductor. |
| Ruta | Macroruta, microruta, barrio, horarios y relaciones de días | Confirmar PostGIS/SRID y qué datos necesita realmente el frontend. |
| Asignación | Microruta, cuadrilla, vehículo, estado, fecha y tiempos reales | Resolver unicidad por día, segundo viaje y conflictos de horario antes del contrato definitivo. |
| Seguimiento | `vehicle_position` con punto geográfico y marca de tiempo | No exponer posiciones hasta aprobar necesidad, autorización, frecuencia y retención (#91). |

Las rutas marcadas como propuestas y sus reglas de dominio siguen pendientes hasta que BD y producto confirmen el diccionario y las HUs. No codificar límites, estados o valores de catálogo por inferencia. Los endpoints implementados y marcados en OpenAPI permanecen sujetos al contrato común de esta versión.

## Fuentes y decisiones abiertas

Issue #66 (contrato), #70 (permisos), #71 (auth), #72 (vehículos), #78–#79 (rutas), #81/#93 (asignaciones), #84 (auditoría), #85 (órdenes), PR #47 (health), PR #50 (alcance y reglas todavía pendientes). El estado real de cada operación se indica en OpenAPI con `x-vintra-status`; el resto de rutas son propuestas.

Validación del documento: `npx --yes @redocly/cli lint docs/openapi.yaml`.
