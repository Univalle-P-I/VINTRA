# Evidencia QA: restricciones y flujo de vehículos

Fecha de ejecución: 2026-12-03.

## Alcance y entorno

Las pruebas PostgreSQL se ejecutaron contra una instancia PostGIS desechable,
escuchando únicamente en `127.0.0.1:55432`, con la base `vintra_test`. La prueba
de migraciones creó un esquema temporal vacío, aplicó las 41 migraciones y lo
eliminó al terminar. Las placas se generan aleatoriamente; las demás entradas
son valores ficticios. No se usaron datos de producción.

## Resultados por escenario

| Escenario | Datos ficticios/controlados | Resultado esperado | Resultado obtenido | Restricción o validación | Estado |
| --- | --- | --- | --- | --- | --- |
| Migraciones desde esquema vacío | Esquema temporal nuevo dentro de `vintra_test` | Aplicar todas las migraciones y crear el esquema de vehículo | Se aplicaron 41 migraciones; columnas, nulabilidad, estados y constraints verificados | `vehicle`, `vehicle_type`, enum `vehicle_status`, PK, FK, unique y checks | Aprobado |
| Registro válido y consulta | Placa aleatoria `V` + 5 caracteres, tipo activo, 1000 kg, 7 yd³ | `POST` 201; consulta individual y listado devuelven el vehículo | Registro 201; detalle y listado 200 con estado `AVAILABLE` y asignable | Campos obligatorios y contrato de lectura | Aprobado |
| Placa duplicada | Reenvío del mismo cuerpo y placa ficticia | Rechazo 409 y una sola coincidencia | API devuelve `CONFLICT`; el listado conserva exactamente un registro | `uq_vehicle_plate` y mapeo de SQLSTATE `23505` | Aprobado |
| Campos requeridos ausentes | Cuerpo `{}` | 400 con detalles de campos requeridos | `VALIDATION_ERROR` enumera tipo, estado, placa y capacidades | Validación DTO; columnas requeridas no nulas | Aprobado |
| Valores y formatos inválidos | Placa `TOO-LONG`, capacidad `-1`, estado `FLYING` | 400 sin persistir vehículo | Las tres entradas fueron rechazadas con `VALIDATION_ERROR` | Longitud/formato de placa, capacidad y enum API | Aprobado |
| Vehículo inexistente | UUID aleatorio | 404 con formato API común | `NOT_FOUND`, `details: []` | Búsqueda por identificador | Aprobado |
| Cambio de estado y disponibilidad | `AVAILABLE` → `OUT_OF_SERVICE` con motivo ficticio; intento directo de volver a `AVAILABLE` | Inhabilitado no asignable; transición directa rechazada; mantenimiento permite recuperación | Motivo persistido y consultable; `onlyAssignable=true` lo excluye; transición inválida 409; recuperación por `MAINTENANCE` y luego `AVAILABLE` aceptada | Reglas de transición documentadas y disponibilidad | Aprobado |
| Vehículo no utilizable en asignación | Estados `MAINTENANCE`, `IN_USE`, `OUT_OF_SERVICE` y vehículo `AVAILABLE` inactivo | Cada intento de asignación responde 409 y no crea asignación | Los cuatro casos respondieron 409; recuento por vehículo quedó en cero | Requisito de vehículo activo y asignable | Aprobado |
| Clave foránea inválida | `vehicle_type_id` UUID inexistente | Inserción rechazada | PostgreSQL devolvió `23503`, `fk_vehicle_vehicle_type` | FK `fk_vehicle_vehicle_type` | Aprobado |
| Capacidades negativas | `capacity_kg=-1`; `capacity_yd3=-1` | Inserciones rechazadas | PostgreSQL devolvió `23514` con el check correspondiente en ambos casos | `ck_vehicle_capacity_kg`, `ck_vehicle_capacity_yd3` | Aprobado |
| Columna obligatoria nula | `plate=NULL` | Inserción rechazada | PostgreSQL devolvió `23502` para `plate` | `NOT NULL` | Aprobado |

## Comandos y resultados

Los comandos se ejecutaron desde `backend` con la conexión configurada para la
base aislada `vintra_test`. Para ejecutar la suite de asignaciones y la suite
E2E completa se configuró además `RUN_DB_E2E=true`.

| Comando | Resultado |
| --- | --- |
| `npm run test:migrations` | Aprobado: 41 migraciones sobre esquema vacío; columnas, nulabilidad, estados y constraints verificados. |
| `npm run test:e2e:prepare` | Aprobado: migraciones, seeders y triggers aplicados en la base desechable. |
| `npm run test:e2e -- --runInBand test/vehicles.e2e-spec.ts` | Aprobado: 1 suite, 7 pruebas. |
| `npm run test:e2e -- --runInBand test/asignaciones.e2e-spec.ts` | Aprobado: 1 suite, 18 pruebas. |
| `npm run test:e2e -- --runInBand` | Aprobado: 5 suites, 35 pruebas. |
| `npm test -- --runInBand` | Aprobado: 46 suites, 274 pruebas. |
| `npm run build` | Aprobado. |
| `npm run lint` | Exit code 0; el linter reporta advertencias existentes en otros módulos y mocks previos de vehículos, sin errores. |

## Defectos y pendientes

- La suite E2E de asignaciones y la suite general de aplicación dependían de que
  el entorno aportara `JWT_SECRET`, pero `e2e.env.example` no lo define. Sin esa
  variable, las suites fallaban durante el arranque antes de ejecutar casos.
  Las pruebas ahora emplean una clave ficticia solo cuando falta la variable y
  restauran el entorno al terminar.
- No quedan defectos de vehículo dentro del alcance ni Issues adicionales
  pendientes. Las advertencias del linter y los avisos de auditoría de paquetes
  observados durante `npm ci` no forman parte de esta corrección; no se cambiaron
  dependencias.
