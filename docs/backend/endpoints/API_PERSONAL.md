# Personal: conductores e integrantes

## Estado y autorización

El CRUD de conductores e integrantes de cuadrilla está integrado en `develop`.
El guard JWT global protege las rutas, pero `PersonalController` no aplica los
roles por operación definidos en el contrato v1. Por tanto, las restricciones
de la columna «Rol contractual» describen el objetivo normativo, no permisos
que actualmente garantice el controlador.

El contrato común de roles está aprobado en
[API_SPECIFICATION.md](../../API_SPECIFICATION.md) y
[OpenAPI](../../openapi.yaml); no está pendiente del issue #66.

## Endpoints implementados

| Método | Ruta | Propósito | Rol contractual | Runtime |
| --- | --- | --- | --- | --- |
| GET | `/api/v1/personal/drivers` | Listar conductores. | ADMIN, OP | JWT global; sin filtro de rol local |
| POST | `/api/v1/personal/drivers` | Registrar un conductor. | ADMIN | JWT global; sin filtro de rol local |
| GET | `/api/v1/personal/drivers/{id}` | Consultar un conductor. | ADMIN, OP | JWT global; sin filtro de rol local |
| PATCH | `/api/v1/personal/drivers/{id}` | Actualizar un conductor. | ADMIN | JWT global; sin filtro de rol local |
| DELETE | `/api/v1/personal/drivers/{id}` | Desactivar lógicamente un conductor. | ADMIN | JWT global; sin filtro de rol local |
| GET | `/api/v1/personal/crew-members` | Listar integrantes. | ADMIN, OP | JWT global; sin filtro de rol local |
| POST | `/api/v1/personal/crew-members` | Registrar un integrante. | ADMIN | JWT global; sin filtro de rol local |
| GET | `/api/v1/personal/crew-members/{id}` | Consultar un integrante. | ADMIN, OP | JWT global; sin filtro de rol local |
| PATCH | `/api/v1/personal/crew-members/{id}` | Actualizar un integrante. | ADMIN | JWT global; sin filtro de rol local |
| DELETE | `/api/v1/personal/crew-members/{id}` | Desactivar lógicamente un integrante. | ADMIN | JWT global; sin filtro de rol local |

Las rutas con `{id}` requieren UUID. La validación global del controlador elimina
propiedades desconocidas y rechaza propiedades no permitidas. Las listas no
tienen paginación y se ordenan por fecha de creación e ID ascendentes.

## Datos y reglas

### Conductores

- Crear: requiere `userAccountId` UUID; `crewId` es opcional o `null`;
  `startedAt` es opcional y, si se envía, debe ser ISO 8601 con zona horaria.
- Actualizar: admite `crewId`, `startedAt`, `endedAt` e `isActive`. Las fechas
  deben incluir zona horaria; `endedAt` no puede ser anterior a `startedAt`.
- El listado filtra por `isActive` (por defecto `true`) y opcionalmente por
  `crewId`.
- El DER relaciona `driver.user_account_id` con `user_account.id`; no usa
  `user_data_id`.

### Integrantes de cuadrilla

- Crear: requiere `fullName` (1–120 caracteres); `crewId` es opcional o `null`.
- Actualizar: admite `fullName`, `crewId` e `isActive`.
- El listado filtra por `isActive` (por defecto `true`) y opcionalmente por
  `crewId`.

`DELETE` es una baja lógica: establece `isActive: false` y devuelve el recurso
actualizado. Para reactivar, se usa `PATCH` con `isActive: true`.

## Operación de disponibilidad

`GET` y `PUT /api/v1/drivers/{driverId}/availability` y
`/api/v1/crew-members/{crewMemberId}/availability` están contratados en
OpenAPI y están implementados con roles ADMIN y OP. Ambos persisten ventanas
individuales; no confundirlas con los horarios operativos de microruta
documentados en [API_TURNOS.md](API_TURNOS.md).

Ambas operaciones requieren los query parameters `from` y `to` en formato
date-time con zona horaria, y `from` debe ser anterior a `to`. `GET` devuelve las ventanas completas que se cruzan con `[from, to)`. `PUT`
reemplaza las ventanas dentro de ese rango y preserva las porciones de ventanas
existentes que lo cruzan; cada ventana enviada debe estar contenida en el rango.
Los intervalos usan inicio inclusivo y fin exclusivo, deben tener duración
positiva y no pueden solaparse para una misma persona.

Al crear una asignación, una ventana `isAvailable: true` debe cubrir el
intervalo completo para el conductor y cada integrante activo de su cuadrilla
derivada. La ausencia de cobertura, o una ventana `isAvailable: false`, impide
la creación con `409`. La comprobación y los reemplazos se serializan mediante
bloqueos transaccionales de los recursos para evitar carreras concurrentes.

Los esquemas, códigos HTTP y envelope de errores de estas operaciones están en
[OpenAPI](../../openapi.yaml) y
[API_SPECIFICATION.md](../../API_SPECIFICATION.md).
