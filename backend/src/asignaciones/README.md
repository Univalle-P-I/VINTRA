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

1. La programación, su horario y la microruta deben existir y estar activos.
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

La disponibilidad de personal se calcula con el estado del conductor/cuadrilla,
la franja de `microroute_schedule` y la ausencia de asignaciones solapadas. El
esquema no tiene una agenda de turnos independiente para conductores o
cuadrillas. Tampoco relaciona capacidad/tipo de vehículo ni cualificaciones del
personal con requisitos de microruta; por ello no se aplica una matriz
automática de compatibilidad ni una regla especial para viajes de 7 yd³. La
selección de esos recursos queda a cargo del operador hasta que exista una
definición funcional y datos de dominio que permitan validarla.

## Validación integrada

`backend/test/asignaciones.e2e-spec.ts` cubre creación, filtros, acceso de
conductores, conflictos concurrentes y reasignación tras cancelación contra
PostgreSQL/PostGIS. El workflow de Backend prepara el esquema con
`npm run test:e2e:prepare` y ejecuta estas pruebas con `RUN_DB_E2E=true`.
Para correrlas localmente, configura `.env.e2e` desde `e2e.env.example`, aplica
el esquema, establece `RUN_DB_E2E=true` en el entorno y ejecuta
`npm run test:e2e -- --runInBand` desde `backend`.
