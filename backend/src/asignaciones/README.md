# Módulo de Asignaciones (VIN-030 / #93)

Implementa las operaciones de asignación definidas en `docs/openapi.yaml`.
NestJS aplica el prefijo global `/api/v1`.

| Método | Ruta | Roles | Descripción |
| --- | --- | --- | --- |
| `POST` | `/api/v1/assignments` | ADMIN, OP | Crea una asignación transaccional. |
| `GET` | `/api/v1/assignments` | ADMIN, OP | Lista proyecciones con filtros `from`, `to`, `crewId`, `vehicleId` y `microrouteId`. |
| `GET` | `/api/v1/assignments/:id` | ADMIN, OP, DRIVER | Consulta detalle; DRIVER solo puede consultar su propia asignación. |

El cuerpo de creación usa los nombres y fechas ISO 8601 del contrato v1:

```json
{
  "driverId": "22222222-2222-4222-8222-222222222222",
  "microrouteScheduleId": "11111111-1111-4111-8111-111111111111",
  "vehicleId": "33333333-3333-4333-8333-333333333333",
  "scheduledStartAt": "2027-03-01T06:00:00-05:00",
  "scheduledEndAt": "2027-03-01T10:00:00-05:00"
}
```

## Reglas de asignación

1. La programación, su horario y la microruta deben existir y estar activos
   para una asignación nueva. Desactivarlos no cancela asignaciones existentes;
   ver las [reglas definitivas del MVP](../../../docs/gestion-github/REGLAS-VIN-30-MVP.md).
2. `scheduledEndAt` debe ser posterior a `scheduledStartAt`. Ambos instantes
   deben corresponder al día ISO de `microrouteScheduleId` y quedar dentro de
   su franja horaria, interpretada en `America/Bogota`.
3. El conductor debe estar activo, vinculado y pertenecer a una cuadrilla
   activa. El vehículo debe estar activo y ser asignable según el módulo de
   flota: estado `AVAILABLE`.
4. No puede haber otra asignación activa (`SCHEDULED` o `IN_PROGRESS`) que se
   cruce con el intervalo solicitado para el conductor, su cuadrilla, el
   vehículo o la microruta. Los intervalos son `[inicio, fin)`, por lo que dos
   asignaciones adyacentes no se cruzan.
5. Las operaciones de escritura bloquean los recursos en una transacción.
   Los conflictos responden `409` con `details` en los nombres públicos del
   contrato. Los errores siguen el envelope común y llevan `requestId`.
6. Una asignación completada o cancelada libera la franja. La migración
   `038_allow_reassignment_after_release.sql` reemplaza la restricción única
   global por un índice único parcial limitado a estados activos.

La API comprueba que una ventana `isAvailable=true` cubra por completo la
asignación para el conductor y cada integrante activo de su cuadrilla; una
ventana ausente, no disponible o parcial se rechaza con `409`. Si no hay
integrantes activos, solo se exige disponibilidad del conductor. Operaciones
administra estas ventanas mediante `GET/PUT /api/v1/drivers/{driverId}/availability`
y `GET/PUT /api/v1/crew-members/{crewMemberId}/availability`. Para el MVP, el operador
selecciona la combinación compatible; el backend no calcula una matriz de
tipo/capacidad/licencias. Consulta el
[alcance definitivo de VIN-30](../../../docs/gestion-github/REGLAS-VIN-30-MVP.md).

## Validación integrada

`backend/test/asignaciones.e2e-spec.ts` cubre creación, filtros, acceso de
conductores, conflictos concurrentes y reasignación tras cancelación contra
PostgreSQL/PostGIS. El workflow de Backend prepara el esquema con
`npm run test:e2e:prepare` y ejecuta estas pruebas con `RUN_DB_E2E=true`.
Para correrlas localmente, configura `.env.e2e` desde `e2e.env.example`, aplica
el esquema, establece `RUN_DB_E2E=true` en el entorno y ejecuta
`npm run test:e2e -- --runInBand` desde `backend`.
