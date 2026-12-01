# Documentación de API – Módulo Personal (Conductores)

> **Estado del contrato:** los endpoints de personal están integrados en `develop`. El guard JWT es global, pero el módulo no aplica restricciones por roles mediante `@Roles()`. Las reglas de autorización por operación siguen pendientes del contrato común (issue #66); la PR #104 se cerró sin integrar y no constituye una decisión aprobada.

## 1. Descripción general

El contrato de El módulo contempla CRUD de conductores y de integrantes de cuadrilla. No declara una consulta de perfil propio (`/me`).

Al registrar un conductor, el cliente proporciona `userAccountId` para asociarlo a una cuenta existente. La PR no crea una cuenta de usuario ni asigna roles.

**Rutas implementadas en `develop`:**

- Conductores: `/api/v1/personal/drivers`
- Integrantes de cuadrilla: `/api/v1/personal/crew-members`

## 2. Seguridad y control de acceso

El módulo está protegido por el guard JWT global de la aplicación. El esquema Bearer debe enviarse mediante `Authorization: Bearer <access_token>`. No se han aplicado roles por operación mediante `@Roles()`, por lo que las restricciones por rol siguen pendientes de una decisión aprobada.

El módulo no declara roles ni restricciones de acceso por operación.

## 3. Endpoints disponibles

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| GET | `/api/v1/personal/drivers` | No definidos | Lista los conductores. |
| GET | `/api/v1/personal/drivers/:id` | No definidos | Consulta un conductor por UUID. |
| POST | `/api/v1/personal/drivers` | No definidos | Registra un conductor. |
| PATCH | `/api/v1/personal/drivers/:id` | No definidos | Actualiza un conductor. |
| DELETE | `/api/v1/personal/drivers/:id` | No definidos | Desactiva un conductor (baja lógica). |

La consulta `/me` no está implementada. El módulo sí define CRUD para integrantes bajo `/api/v1/personal/crew-members`; su detalle se documenta en [API_CUADRILLAS.md](API_CUADRILLAS.md).

---

## 4. Contrato anterior (propuesta no incluida en la PR #143)

> Las secciones 4–10 describen un contrato anterior. Sus rutas, payloads, respuestas, modelo y lógica no deben atribuirse a la PR #143 ni presentarse como el contrato implementado por ella.

### 4.1. Listar conductores

**Método:** GET

**Ruta:** `/api/v1/personal/drivers`

**Autenticación:** no implementada en la PR #143.

**Roles:** no definidos en la PR #143.

**Propósito:**

Consultar los conductores registrados en VINTRA, incluyendo los datos personales y la información de su cuadrilla asociada.

**Parámetros:**

No recibe parámetros de ruta ni query parameters.

**Headers:**

No se define un encabezado `Authorization` en la PR #143.

**Body:**

No requiere.

**Respuesta:**

Devuelve un arreglo de objetos `ConductorPublico`.

Cada elemento contiene:

- `id`
- `userDataId`
- `crewId`
- `firstName`
- `lastName`
- `email`
- `phone`
- `startedAt`
- `endedAt`
- `isActive`

**Lógica interna:**

1. Consulta los registros de `Conductor`.
2. Carga las relaciones `datosUsuario` y `cuadrilla`.
3. Ordena por fecha de inicio de vinculación de forma descendente.
4. Transforma cada registro mediante `toPublic()`.

**Reglas de negocio observadas:**

- No se encontró un filtro que limite el listado a conductores activos.
- Los registros se ordenan desde la vinculación más reciente hasta la más antigua.
- La información personal se obtiene de la entidad `DatosUsuario`.

**Errores documentados:**

- 401: usuario no autenticado.
- 403: rol no autorizado.

### 4.2. Consulta de perfil propio (propuesta no incluida en la PR #143)

> Esta operación no forma parte del contrato declarado en la PR #143. La ruta y el comportamiento que siguen son una propuesta previa, no un endpoint disponible ni confirmado.

**Método:** GET

**Ruta:** `/api/v1/personal/drivers/me`

**Autenticación:** no definida; esta ruta no está incluida en la PR #143.

**Roles:** no definidos.

**Propósito:**

Permitir que un conductor consulte su propio perfil sin proporcionar el identificador de otro conductor.

**Parámetros:**

No recibe parámetros de ruta ni query parameters.

**Headers:**

No se ha definido un encabezado `Authorization` para esta propuesta.

**Body:**

No requiere.

**Lógica interna:**

1. El decorador `@UsuarioAutenticado()` obtiene el usuario autenticado.
2. El controlador extrae `user.userId`.
3. Envía ese identificador a `personalService.obtenerPropio()`.
4. El servicio busca el conductor relacionado con `DatosUsuario.id`.
5. Si existe, devuelve la información pública del conductor.

**Reglas de negocio:**

- El usuario no puede indicar libremente qué conductor consultar.
- La búsqueda se realiza a partir de la identidad autenticada.
- Si el usuario no tiene un registro asociado como conductor, se genera un error 404.

**Errores documentados:**

- 401: usuario no autenticado.
- 403: rol no autorizado.
- 404: no existe un registro de conductor asociado al usuario.

### 4.3. Consultar un conductor por ID

**Método:** GET

**Ruta:** `/api/v1/personal/drivers/:id`

**Autenticación:** no implementada en la PR #143.

**Roles:** no definidos en la PR #143.

**Parámetro de ruta:**

| Parámetro | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | Sí | Identificador del conductor. |

**Headers:**

No se define un encabezado `Authorization` en la PR #143.

**Body:**

No requiere.

**Lógica interna:**

1. `ParseUUIDPipe` valida que el parámetro tenga formato UUID.
2. El servicio busca el conductor por su identificador.
3. Carga las relaciones `datosUsuario` y `cuadrilla`.
4. Transforma el resultado mediante `toPublic()`.

**Errores documentados:**

- 400: identificador con formato inválido.
- 401: usuario no autenticado.
- 403: rol no autorizado.
- 404: conductor inexistente.

### 4.4. Registrar un conductor

**Método:** POST

**Ruta:** `/api/v1/personal/drivers`

**Autenticación:** no implementada en la PR #143.

**Roles:** no definidos en la PR #143.

**Propósito:**

Registrar un conductor creando sus datos personales, su cuenta de acceso y su vinculación como conductor.

**Headers:**

No se define un encabezado `Authorization` en la PR #143.

`Content-Type: application/json`

**Body:**

| Campo | Tipo | Obligatorio | Validación |
| --- | --- | --- | --- |
| `documentType` | Enum | Sí | Debe pertenecer a `TipoDocumento`. |
| `documentId` | String | Sí | No vacío, máximo 20 caracteres. |
| `firstName` | String | Sí | Entre 2 y 80 caracteres; elimina espacios externos. |
| `lastName` | String | Sí | Entre 2 y 80 caracteres; elimina espacios externos. |
| `email` | String | Sí | Correo válido, máximo 254 caracteres; elimina espacios externos y convierte a minúsculas. |
| `phone` | String | No | Máximo 20 caracteres. |
| `password` | String | Sí | Entre 12 y 128 caracteres. |
| `crewId` | UUID o null | No | UUID válido cuando se proporciona; admite null. |

**Lógica interna:**

1. Construye un `CrearUsuarioInternoDto` con los datos recibidos.
2. Asigna automáticamente el rol `DRIVER`.
3. Ejecuta la operación mediante `ContextoAuditoriaService`.
4. Si se proporciona `crewId`, consulta la cuadrilla y verifica que esté activa.
5. Si la cuadrilla no existe o está inactiva, genera un error 404.
6. Invoca `UsuariosService.crearEntidades()` para crear las entidades del usuario.
7. Crea el registro de `Conductor` asociado a los datos personales y a la cuadrilla.
8. Establece `activo = true` y `finVinculacion = null`.
9. Devuelve la representación pública del conductor.

**Reglas de negocio:**

- El rol se establece como `DRIVER`; no lo selecciona el cliente.
- La cuadrilla es opcional.
- Si no se proporciona `crewId`, el conductor se crea sin cuadrilla.
- Si se proporciona una cuadrilla, debe existir y estar activa.
- La operación se ejecuta dentro del contexto de auditoría utilizando el usuario actor y la IP de la solicitud.
- No se observan reglas de complejidad de contraseña dentro de este DTO; las reglas adicionales, si existen, deben verificarse en el módulo de usuarios.

**Respuesta documentada:**

Código HTTP: 201 Created.

Devuelve los datos públicos del conductor creado.

**Errores documentados:**

- 400: información de entrada inválida.
- 401: usuario no autenticado.
- 403: rol no autorizado.
- 404: cuadrilla inexistente o inactiva.
- 409: correo o documento asociado a otro usuario.

### 4.5. Actualizar un conductor

**Método:** PATCH

**Ruta:** `/api/v1/personal/drivers/:id`

**Autenticación:** no implementada en la PR #143.

**Roles:** no definidos en la PR #143.

**Parámetro de ruta:**

| Parámetro | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | Sí | Identificador del conductor. |

**Headers:**

No se define un encabezado `Authorization` en la PR #143.

`Content-Type: application/json`

**Body:**

Todos los campos son opcionales.

| Campo | Tipo | Validación |
| --- | --- | --- |
| `firstName` | String | Entre 2 y 80 caracteres; elimina espacios externos. |
| `lastName` | String | Entre 2 y 80 caracteres; elimina espacios externos. |
| `email` | String | Correo válido, máximo 254 caracteres; elimina espacios externos y convierte a minúsculas. |
| `phone` | String o null | Máximo 20 caracteres; admite null. |
| `crewId` | UUID o null | UUID válido cuando se proporciona; admite null. |
| `isActive` | Boolean | Debe ser true o false. |

**Lógica interna:**

1. Valida el UUID del conductor.
2. Busca el conductor y carga sus relaciones.
3. Si no existe, devuelve 404.
4. Actualiza los datos personales cuando se proporcionan campos correspondientes.
5. Si se envía `crewId = null`, elimina la asociación con la cuadrilla.
6. Si se proporciona un UUID de cuadrilla, comprueba que exista y esté activa.
7. Actualiza el estado cuando se proporciona `isActive`.
8. Guarda los cambios de `DatosUsuario`.
9. Guarda los cambios de `Conductor`.
10. Devuelve la representación pública actualizada.

**Reglas de negocio:**

- La actualización es parcial.
- Los campos omitidos conservan sus valores.
- Una cuadrilla nueva debe existir y estar activa.
- Se puede desvincular un conductor de su cuadrilla enviando `crewId = null`.
- Se puede activar o desactivar mediante `isActive`.
- La operación se ejecuta dentro del contexto de auditoría.
- El servicio no modifica automáticamente `finVinculacion` cuando cambia `isActive`.
- El DTO permite que se envíe un objeto vacío; no se observa una validación que exija al menos un campo modificable.

**Errores documentados:**

- 400: UUID o información de entrada inválida.
- 401: usuario no autenticado.
- 403: rol no autorizado.
- 404: conductor o cuadrilla inexistente/inactiva.
- 409: correo o documento asociado a otro usuario.

---

## 5. Transformación de la respuesta

El servicio utiliza la interfaz `ConductorPublico` y el método privado `toPublic()` para evitar devolver directamente las entidades de TypeORM.

La respuesta combina información de:

- `Conductor`: identificador, cuadrilla, fechas de vinculación y estado.
- `DatosUsuario`: identificador de datos personales, nombres, apellidos, correo y teléfono.

La estructura pública es:

| Campo | Origen |
| --- | --- |
| `id` | Conductor |
| `userDataId` | DatosUsuario |
| `crewId` | Cuadrilla relacionada |
| `firstName` | DatosUsuario |
| `lastName` | DatosUsuario |
| `email` | DatosUsuario |
| `phone` | DatosUsuario |
| `startedAt` | Conductor |
| `endedAt` | Conductor |
| `isActive` | Conductor |

Si no existe una cuadrilla asociada, `crewId` se devuelve como `null`.

## 6. Entidad y relación con la base de datos

**Entidad:** `Conductor`

**Tabla:** `driver`

**Diferencia crítica con las migraciones integradas:** esta entidad y este mapeo reflejan el código TypeORM, que utiliza `driver.user_data_id` y la relación `DatosUsuario`. En cambio, `016_create_driver.sql` de la PR #115 define `driver.user_account_id` como FK a `user_account`; además, esa PR no crea una tabla `user_data`. El esquema del código y la migración no son intercambiables ni compatibles sin una decisión y un cambio coordinado. La integración de la PR #115 en `develop` no demuestra que el esquema se haya desplegado.

| Propiedad | Columna | Tipo / comportamiento |
| --- | --- | --- |
| `id` | `id` | UUID, clave primaria. |
| `datosUsuario` | `user_data_id` | Relación ManyToOne obligatoria. |
| `cuadrilla` | `crew_id` | Relación ManyToOne opcional. |
| `inicioVinculacion` | `started_at` | timestamptz, valor predeterminado now(). |
| `finVinculacion` | `ended_at` | timestamptz, admite NULL. |
| `activo` | `is_active` | boolean, valor predeterminado true. |
| `actualizadoEn` | `updated_at` | timestamptz, valor predeterminado now(). |
| `creadoEn` | `created_at` | timestamptz, valor predeterminado now(). |

**Relaciones:**

- `DatosUsuario`: relación obligatoria mediante `user_data_id`.
- `Cuadrilla`: relación opcional mediante `crew_id`.

**Índices y restricciones declaradas en la entidad:**

- `idx_driver_user_data_id`: índice sobre la relación con datos personales.
- `idx_driver_crew_id`: índice sobre la relación con cuadrilla.
- `fk_driver_user_data`: clave foránea hacia datos personales.
- `fk_driver_crew`: clave foránea hacia cuadrilla.
- `driver_pkey`: clave primaria.
- `ck_driver_dates`: establece que `ended_at` sea NULL o no sea anterior a `started_at`.

**Observación técnica:**

`updated_at` utiliza `default: now()`, pero no está declarado mediante `@UpdateDateColumn()`. La entidad, por sí sola, no garantiza que TypeORM actualice automáticamente esta columna en cada modificación.

**Estado del esquema:**

La entidad representa el modelo esperado por el código, no el DDL integrado mediante la PR #115. En particular, el nombre de la FK y la tabla referenciada difieren como se indica arriba. No debe asumirse que este mapeo funcionará con las migraciones ni que estas estén desplegadas en una base compartida.

## 7. Auditoría

Las operaciones de creación y actualización reciben:

- `actorId`: identificador del usuario que realiza la operación.
- `requestIp`: dirección IP de la solicitud.

Ambas operaciones utilizan `ContextoAuditoriaService.ejecutar()` para ejecutar su lógica dentro del contexto de auditoría.

Las consultas no invocan directamente este contexto en el servicio de personal.

La implementación concreta del registro de auditoría corresponde al módulo de auditoría.

## 8. Manejo de errores

| Situación | Excepción / código |
| --- | --- |
| Conductor inexistente | NotFoundException / 404 |
| Cuadrilla inexistente o inactiva | NotFoundException / 404 |
| Violación de unicidad PostgreSQL `23505` | ConflictException / 409 |
| UUID inválido | Error de validación de ParseUUIDPipe / 400 |
| DTO inválido | Error de validación / 400 |
| JWT inválido, ausente o revocado | UnauthorizedException / 401 |
| Rol no autorizado | ForbiddenException / 403 |

El método `throwIfUniqueViolation()` identifica el código PostgreSQL `23505` y lo convierte en un conflicto HTTP.

El mensaje implementado indica que el correo o documento ya está asociado a otro usuario.

## 9. Pruebas unitarias

**Archivo:** `src/personal/personal.service.spec.ts`

**Ejecución:**

`npm test -- --runInBand src/personal`

**Resultado observado:**

- Suites aprobadas: 1 de 1.
- Pruebas aprobadas: 14 de 14.
- Pruebas fallidas: 0.
- Tiempo: 2.032 segundos.

**Cobertura funcional observada:**

| Funcionalidad | Pruebas |
| --- | ---: |
| Listar conductores | 1 |
| Consultar conductor por ID | 2 |
| Consultar perfil propio | 2 |
| Crear conductor | 4 |
| Actualizar conductor | 5 |
| **Total** | **14** |

Las pruebas verifican consultas, transformación de respuestas, creación con y sin cuadrilla, validación de cuadrillas activas, actualización parcial, desvinculación de cuadrillas y manejo de violaciones de unicidad.

**Limitaciones:**

Las pruebas son unitarias y utilizan repositorios, servicios y contexto de auditoría simulados. No demuestran por sí solas:

- La integración real con PostgreSQL.
- La ejecución efectiva de transacciones en la base de datos.
- La creación real de registros de auditoría.
- La aplicación de las migraciones.
- La protección real de los endpoints mediante JWT y roles.
- El comportamiento automático de `updated_at`.

No se identificó un archivo de pruebas específico del controlador dentro de los archivos revisados.

## 10. Observaciones y aspectos pendientes

1. El módulo implementa `DELETE /personal/drivers/:id` como baja lógica; no se documenta un borrado físico.
2. El listado no filtra explícitamente los conductores inactivos.
3. La desactivación no establece automáticamente `ended_at`.
4. El DTO de actualización admite un objeto vacío.
5. La entidad no declara `updated_at` como `@UpdateDateColumn()`.
6. Las pruebas unitarias no sustituyen las pruebas de integración con PostgreSQL.
7. Debe verificarse la coherencia de las restricciones de unicidad y relaciones cuando las migraciones sean aprobadas.
8. No se encontraron en este módulo operaciones para modificar el tipo o número de documento ni la contraseña del conductor.

## 11. Estado de integración

El módulo integrado declara CRUD de conductores e integrantes, incluyendo bajas lógicas. Utiliza autenticación JWT global, pero no se han definido permisos por rol mediante `@Roles()`; esos aspectos requieren una decisión aprobada.

## 12. Conclusión

El módulo integrado declara CRUD de conductores y miembros de cuadrilla bajo `/personal/drivers` y `/personal/crew-members`. Usa autenticación JWT global, pero no tiene restricciones por rol. La autorización por operación sigue pendiente de aprobación.

El registro de conductores recibe un `userAccountId` de una cuenta existente. La PR no crea cuentas, asigna roles ni implementa autenticación.

La PR incluye pruebas para sus endpoints; esta documentación no afirma que se hayan ejecutado en esta revisión. La migración de referencia de la PR #115 está integrada en `develop`, pero eso no confirma que el esquema esté desplegado en una base de datos.
