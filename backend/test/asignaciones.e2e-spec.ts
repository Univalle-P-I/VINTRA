import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { diaIso } from './../src/asignaciones/asignaciones.utils';
import { issueE2eToken } from './e2e-auth';

/**
 * Prueba de integración de la API de asignaciones contra PostgreSQL real
 * (VIN-030 / #93). Usa el esquema de `database/migrations`, que requiere PostGIS.
 *
 * Corre con RUN_DB_E2E=true y una base con las migraciones aplicadas.
 */
const describeConBd =
  process.env.RUN_DB_E2E === 'true' ? describe : describe.skip;
const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';

// Lunes 2027-03-01, de 06:00 a 10:00 hora local (UTC-5) = 11:00-15:00 UTC.
const FECHA = '2027-03-01';

interface Escenario {
  vehiculoA: string;
  vehiculoB: string;
  conductorA: string;
  conductorB: string;
  cuadrillaA: string;
  usuarioA: string;
  usuarioB: string;
  progA: string;
  progB: string;
}

describeConBd('Asignaciones (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let token: string;
  const originalJwtSecret = process.env.JWT_SECRET;
  const sufijo = randomUUID().replace(/-/g, '').slice(0, 8);
  let contador = 0;

  // Ids creados, para limpiar al final.
  const creados = {
    vehicleTypes: [] as string[],
    vehiculos: [] as string[],
    cuadrillas: [] as string[],
    conductores: [] as string[],
    macrorutas: [] as string[],
    horarios: [] as string[],
    usuarios: [] as string[],
  };

  async function insertar(sql: string, params: unknown[]): Promise<string> {
    const filas = (await db.query(sql, params)) as { id: string }[];
    return filas[0].id;
  }

  /** Crea recursos independientes: 2 vehículos, 2 conductores (cada uno en su cuadrilla) y 2 programaciones que se cruzan. */
  async function prepararEscenario(): Promise<Escenario> {
    const n = ++contador;
    const etiqueta = `${sufijo}${n}`;

    const tipo = await insertar(
      'INSERT INTO vehicle_type (code, name) VALUES ($1, $2) RETURNING id',
      [`E2E-${etiqueta}`, 'E2E'],
    );
    creados.vehicleTypes.push(tipo);

    const vehiculos: string[] = [];
    for (const letra of ['A', 'B']) {
      const sufijoPlaca = randomUUID().replace(/-/g, '').slice(0, 5);
      const placa = `${letra}${sufijoPlaca}`.toUpperCase();
      const id = await insertar(
        `INSERT INTO vehicle (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', $2, 1000, 10) RETURNING id`,
        [tipo, placa],
      );
      vehiculos.push(id);
      creados.vehiculos.push(id);
    }

    const conductores: string[] = [];
    const cuadrillas: string[] = [];
    const usuarios: string[] = [];
    for (const letra of ['A', 'B']) {
      const usuario = await insertar(
        `INSERT INTO user_account (user_status, document_type, document_id, pwd_hash, first_name, last_name)
         VALUES ('ACTIVE', 'CC', $1, 'x', 'E2E', 'Conductor') RETURNING id`,
        [`E2E${letra}${etiqueta}`],
      );
      usuarios.push(usuario);
      creados.usuarios.push(usuario);
      const cuadrilla = await insertar(
        'INSERT INTO crew (name) VALUES ($1) RETURNING id',
        [`E2E ${letra} ${etiqueta}`],
      );
      creados.cuadrillas.push(cuadrilla);
      cuadrillas.push(cuadrilla);
      const conductor = await insertar(
        'INSERT INTO driver (user_account_id, crew_id) VALUES ($1, $2) RETURNING id',
        [usuario, cuadrilla],
      );
      await db.query(
        `INSERT INTO staff_availability (driver_id, start_at, end_at, is_available)
         VALUES ($1, '2027-03-01T05:00:00-05:00', '2027-03-01T11:00:00-05:00', TRUE)`,
        [conductor],
      );
      conductores.push(conductor);
      creados.conductores.push(conductor);
    }

    const macro = await insertar(
      `INSERT INTO macroroute (code, name, geom)
       VALUES ($1, 'E2E', ST_GeomFromText('MULTILINESTRING((-77.0 3.8, -77.01 3.81))', 4326)) RETURNING id`,
      [`E2E-M-${etiqueta}`],
    );
    creados.macrorutas.push(macro);

    const horario = await insertar(
      `INSERT INTO schedule (name, start_time, end_time) VALUES ('E2E', '06:00', '10:00') RETURNING id`,
      [],
    );
    creados.horarios.push(horario);

    const programaciones: string[] = [];
    for (const letra of ['A', 'B']) {
      const micro = await insertar(
        `INSERT INTO microroute (macroroute_id, code, name, geom)
         VALUES ($1, $2, 'E2E', ST_GeomFromText('MULTILINESTRING((-77.0 3.8, -77.01 3.81))', 4326)) RETURNING id`,
        [macro, `E2E-${letra}-${etiqueta}`],
      );
      programaciones.push(
        await insertar(
          `INSERT INTO microroute_schedule (microroute_id, schedule_id, day_of_week)
           VALUES ($1, $2, $3) RETURNING id`,
          [micro, horario, diaIso(FECHA)],
        ),
      );
    }

    return {
      vehiculoA: vehiculos[0],
      vehiculoB: vehiculos[1],
      conductorA: conductores[0],
      conductorB: conductores[1],
      cuadrillaA: cuadrillas[0],
      usuarioA: usuarios[0],
      usuarioB: usuarios[1],
      progA: programaciones[0],
      progB: programaciones[1],
    };
  }

  function crear(cuerpo: object, conToken = true) {
    const peticion = request(app.getHttpServer()).post('/api/v1/assignments');
    return (
      conToken ? peticion.set('Authorization', `Bearer ${token}`) : peticion
    ).send(cuerpo);
  }

  async function contarPorVehiculo(vehiculoId: string): Promise<number> {
    const filas = (await db.query(
      'SELECT count(*)::int AS total FROM assignment WHERE vehicle_id = $1',
      [vehiculoId],
    )) as { total: number }[];
    return filas[0].total;
  }

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    db = app.get(DataSource);
    const usuarioAdmin = await insertar(
      `INSERT INTO user_account (user_status, document_type, document_id, pwd_hash, first_name, last_name)
       VALUES ('ACTIVE', 'CC', $1, 'x', 'E2E', 'Admin') RETURNING id`,
      [`E2EADMIN${sufijo}`],
    );
    creados.usuarios.push(usuarioAdmin);
    token = await issueE2eToken(app, usuarioAdmin, 'ADMIN');
  }, 30000);

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        if (creados.vehiculos.length > 0) {
          await db.query(
            `DELETE FROM assignment_log
             WHERE entity_id IN (
               SELECT id FROM assignment WHERE vehicle_id = ANY($1)
             )`,
            [creados.vehiculos],
          );
          // Las FK con ON DELETE CASCADE eliminan microrutas, programaciones y asignaciones.
          await db.query('DELETE FROM assignment WHERE vehicle_id = ANY($1)', [
            creados.vehiculos,
          ]);
        }
        const tablas: [string, string[]][] = [
          ['driver', creados.conductores],
          ['crew', creados.cuadrillas],
          ['vehicle', creados.vehiculos],
          ['vehicle_type', creados.vehicleTypes],
          ['macroroute', creados.macrorutas],
          ['schedule', creados.horarios],
          ['user_account', creados.usuarios],
        ];
        for (const [tabla, ids] of tablas) {
          if (ids.length > 0) {
            await db.query(`DELETE FROM ${tabla} WHERE id = ANY($1)`, [ids]);
          }
        }
      }
    } finally {
      await app?.close();
      if (originalJwtSecret === undefined) {
        delete process.env.JWT_SECRET;
      } else {
        process.env.JWT_SECRET = originalJwtSecret;
      }
    }
  }, 30000);

  it('rechaza con 401 una solicitud sin token', async () => {
    await crear({}, false).expect(401);
  });

  it('persiste una asignación válida y devuelve la proyección contractual', async () => {
    const e = await prepararEscenario();

    const respuesta = await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);

    expect(respuesta.body).toMatchObject({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      assignmentStatus: 'SCHEDULED',
      isActive: true,
      scheduledStartAt: '2027-03-01T11:00:00.000Z',
      scheduledEndAt: '2027-03-01T15:00:00.000Z',
      crew: { id: expect.any(String), name: expect.any(String) },
      microroute: { id: expect.any(String), name: 'E2E' },
      vehicle: { id: e.vehiculoA, plate: expect.any(String) },
      conflicts: [],
    });
    const filas = (await db.query(
      `SELECT assignment_status::text AS estado,
              to_char(scheduled_start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI') AS inicio
       FROM assignment WHERE vehicle_id = $1`,
      [e.vehiculoA],
    )) as { estado: string; inicio: string }[];
    expect(filas).toEqual([
      { estado: 'SCHEDULED', inicio: '2027-03-01T11:00' },
    ]);
  });

  it('registra una sola vez cada cambio y restringe la consulta del historial', async () => {
    const e = await prepararEscenario();
    const asignacion = await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${asignacion.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        assignmentStatus: 'IN_PROGRESS',
        startedAt: '2027-03-01T06:05:00-05:00',
      })
      .expect(200);

    const registros = (await db.query(
      `SELECT action::text AS action, actor_id, "old", "new"
       FROM assignment_log
       WHERE entity_id = $1
       ORDER BY created_at ASC, id ASC`,
      [asignacion.body.id],
    )) as {
      action: string;
      actor_id: string | null;
      old: Record<string, unknown> | null;
      new: Record<string, unknown> | null;
    }[];

    expect(registros).toHaveLength(2);
    expect(registros[0]).toMatchObject({
      action: 'CREATE',
      actor_id: expect.any(String),
      old: null,
    });
    expect(registros[0].new).toMatchObject({
      assignment_status: 'SCHEDULED',
      is_active: true,
    });
    expect(registros[1]).toMatchObject({
      action: 'UPDATE',
      actor_id: expect.any(String),
    });
    expect(registros[1].old).toMatchObject({
      assignment_status: 'SCHEDULED',
    });
    expect(registros[1].new).toMatchObject({
      assignment_status: 'IN_PROGRESS',
    });

    const historial = await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asignacion.body.id}/history`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(historial.body).toHaveLength(2);
    expect(historial.body.map((registro: { action: string }) => registro.action))
      .toEqual(['CREATE', 'UPDATE']);
    expect(historial.body[1]).toMatchObject({
      entityId: asignacion.body.id,
      actorId: expect.any(String),
      action: 'UPDATE',
    });

    const conductorToken = await issueE2eToken(app, e.usuarioA, 'DRIVER');

    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asignacion.body.id}/history`)
      .set('Authorization', `Bearer ${conductorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${asignacion.body.id}/history`)
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'DELETE' })
      .expect(404);
  });

  it('rechaza cruces de la misma microruta aunque cambien los recursos', async () => {
    const e = await prepararEscenario();
    const [ruta] = (await db.query(
      'SELECT microroute_id, day_of_week FROM microroute_schedule WHERE id = $1',
      [e.progA],
    )) as { microroute_id: string; day_of_week: number }[];
    const horarioSolapado = await insertar(
      `INSERT INTO schedule (name, start_time, end_time)
       VALUES ('E2E overlap', '08:00', '10:00') RETURNING id`,
      [],
    );
    creados.horarios.push(horarioSolapado);
    const programacionSolapada = await insertar(
      `INSERT INTO microroute_schedule (microroute_id, schedule_id, day_of_week)
       VALUES ($1, $2, $3) RETURNING id`,
      [ruta.microroute_id, horarioSolapado, ruta.day_of_week],
    );

    await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);

    const respuesta = await crear({
      driverId: e.conductorB,
      microrouteScheduleId: programacionSolapada,
      vehicleId: e.vehiculoB,
      scheduledStartAt: '2027-03-01T08:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(409);

    expect(respuesta.body.details).toContainEqual({
      field: 'resources',
      reason: 'Solapamiento detectado: MICROROUTE_OVERLAP.',
    });
    expect(await contarPorVehiculo(e.vehiculoB)).toBe(0);
  });

  it('rechaza la asignación si el conductor no tiene disponibilidad registrada', async () => {
    const e = await prepararEscenario();
    await db.query('DELETE FROM staff_availability WHERE driver_id = $1', [
      e.conductorA,
    ]);

    const respuesta = await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(409);

    expect(respuesta.body.details).toContainEqual({
      field: 'driverId',
      reason:
        'El conductor no tiene una ventana disponible que cubra toda la asignación.',
    });
    expect(await contarPorVehiculo(e.vehiculoA)).toBe(0);
  });

  it.each([
    ['no tiene ventana registrada', null],
    [
      'solo tiene una ventana parcial',
      {
        startAt: '2027-03-01T07:00:00-05:00',
        endAt: '2027-03-01T09:00:00-05:00',
      },
    ],
  ])(
    'rechaza la asignación si un integrante activo de la cuadrilla %s',
    async (_descripcion, ventana) => {
      const e = await prepararEscenario();
      const integrante = await insertar(
        'INSERT INTO crew_member (crew_id, full_name) VALUES ($1, $2) RETURNING id',
        [e.cuadrillaA, `E2E Integrante ${sufijo}`],
      );

      if (ventana) {
        await db.query(
          `INSERT INTO staff_availability (crew_member_id, start_at, end_at, is_available)
           VALUES ($1, $2, $3, TRUE)`,
          [integrante, ventana.startAt, ventana.endAt],
        );
      }

      const respuesta = await crear({
        driverId: e.conductorA,
        microrouteScheduleId: e.progA,
        vehicleId: e.vehiculoA,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }).expect(409);

      expect(respuesta.body.details).toContainEqual({
        field: 'crewMemberId',
        reason:
          'Todos los integrantes activos de la cuadrilla deben tener una ventana disponible que cubra toda la asignación.',
      });
      expect(await contarPorVehiculo(e.vehiculoA)).toBe(0);
    },
  );

  it('reemplaza ventanas dentro del rango y conserva los tramos externos', async () => {
    const e = await prepararEscenario();

    const respuesta = await request(app.getHttpServer())
      .put(`/api/v1/drivers/${e.conductorA}/availability`)
      .set('Authorization', `Bearer ${token}`)
      .query({
        from: '2027-03-01T06:00:00-05:00',
        to: '2027-03-01T10:00:00-05:00',
      })
      .send({
        driverId: e.conductorA,
        windows: [
          {
            startAt: '2027-03-01T06:00:00-05:00',
            endAt: '2027-03-01T09:00:00-05:00',
            isAvailable: true,
          },
        ],
      })
      .expect(200);

    expect(respuesta.body).toEqual({
      driverId: e.conductorA,
      windows: [
        {
          startAt: '2027-03-01T10:00:00.000Z',
          endAt: '2027-03-01T11:00:00.000Z',
          isAvailable: true,
        },
        {
          startAt: '2027-03-01T11:00:00.000Z',
          endAt: '2027-03-01T14:00:00.000Z',
          isAvailable: true,
        },
        {
          startAt: '2027-03-01T15:00:00.000Z',
          endAt: '2027-03-01T16:00:00.000Z',
          isAvailable: true,
        },
      ],
    });

    const consulta = await request(app.getHttpServer())
      .get(`/api/v1/drivers/${e.conductorA}/availability`)
      .set('Authorization', `Bearer ${token}`)
      .query({
        from: '2027-03-01T05:00:00-05:00',
        to: '2027-03-01T11:00:00-05:00',
      })
      .expect(200);
    expect(consulta.body).toEqual(respuesta.body);
  });

  it('restringe las ventanas de disponibilidad a ADMIN y OP', async () => {
    const e = await prepararEscenario();
    const driverToken = await issueE2eToken(app, randomUUID(), 'DRIVER');

    await request(app.getHttpServer())
      .get(`/api/v1/drivers/${e.conductorA}/availability`)
      .set('Authorization', `Bearer ${driverToken}`)
      .query({
        from: '2027-03-01T05:00:00-05:00',
        to: '2027-03-01T11:00:00-05:00',
      })
      .expect(403);
  });

  it('filtra la colección y devuelve solo el contrato público', async () => {
    const e = await prepararEscenario();
    await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);

    const respuesta = await request(app.getHttpServer())
      .get(`/api/v1/assignments?vehicleId=${e.vehiculoA}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(respuesta.body).toHaveLength(1);
    expect(respuesta.body[0]).toMatchObject({
      driverId: e.conductorA,
      vehicleId: e.vehiculoA,
      conflicts: [],
    });
    expect(respuesta.body[0]).not.toHaveProperty('conductorId');
  });

  it('filtra por conductor e incluye su nombre en cada asignación', async () => {
    const e = await prepararEscenario();
    const creada = await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);
    expect(creada.body.driver).toEqual({ id: e.conductorA, fullName: 'E2E Conductor' });

    const delConductor = await request(app.getHttpServer())
      .get(`/api/v1/assignments?driverId=${e.conductorA}&from=2027-03-01T00:00:00-05:00&to=2027-03-02T00:00:00-05:00`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(delConductor.body.map((a: { id: string }) => a.id)).toEqual([creada.body.id]);
    expect(delConductor.body[0].driver).toEqual({ id: e.conductorA, fullName: 'E2E Conductor' });

    const delOtro = await request(app.getHttpServer())
      .get(`/api/v1/assignments?driverId=${e.conductorB}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(delOtro.body).toEqual([]);

    await request(app.getHttpServer())
      .get('/api/v1/assignments?driverId=no-es-uuid')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('permite a DRIVER consultar solo asignaciones propias', async () => {
    const e = await prepararEscenario();
    const asignacion = await crear({
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    }).expect(201);
    const tokenPropio = await issueE2eToken(app, e.usuarioA, 'DRIVER');
    const tokenAjeno = await issueE2eToken(app, e.usuarioB, 'DRIVER');

    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asignacion.body.id}`)
      .set('Authorization', `Bearer ${tokenPropio}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${asignacion.body.id}`)
      .set('Authorization', `Bearer ${tokenAjeno}`)
      .expect(404);
  });

  it.each([
    ['en mantenimiento', 'MAINTENANCE', true],
    ['en uso', 'IN_USE', true],
    ['inhabilitado', 'OUT_OF_SERVICE', true],
    ['inactivo', 'AVAILABLE', false],
  ])(
    'rechaza con 409 la asignación de un vehículo %s',
    async (_description, status, isActive) => {
      const e = await prepararEscenario();
      await db.query(
        'UPDATE vehicle SET vehicle_status = $2, is_active = $3 WHERE id = $1',
        [e.vehiculoA, status, isActive],
      );

      const respuesta = await crear({
        driverId: e.conductorA,
        microrouteScheduleId: e.progA,
        vehicleId: e.vehiculoA,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }).expect(409);

      expect(respuesta.body.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'vehicleId' }),
        ]),
      );
      expect(await contarPorVehiculo(e.vehiculoA)).toBe(0);
    },
  );

  it('permite reutilizar la franja después de cancelar la asignación anterior', async () => {
    const e = await prepararEscenario();
    const cuerpo = {
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    };
    const anterior = await crear(cuerpo).expect(201);
    await db.query(
      `UPDATE assignment SET assignment_status = 'CANCELLED' WHERE id = $1`,
      [anterior.body.id],
    );

    await crear(cuerpo).expect(201);
    expect(await contarPorVehiculo(e.vehiculoA)).toBe(2);
  });

  it('dos solicitudes idénticas simultáneas: una se guarda y la otra recibe 409', async () => {
    const e = await prepararEscenario();
    const cuerpo = {
      driverId: e.conductorA,
      microrouteScheduleId: e.progA,
      vehicleId: e.vehiculoA,
      scheduledStartAt: '2027-03-01T06:00:00-05:00',
      scheduledEndAt: '2027-03-01T10:00:00-05:00',
    };

    const [r1, r2] = await Promise.all([crear(cuerpo), crear(cuerpo)]);

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await contarPorVehiculo(e.vehiculoA)).toBe(1);
  });

  it('dos solicitudes simultáneas que se cruzan por el mismo vehículo: no hay doble reserva', async () => {
    // Programaciones distintas: la restricción única de la BD no lo detecta;
    // solo lo evitan los bloqueos y la validación de cruce del servicio.
    const e = await prepararEscenario();

    const [r1, r2] = await Promise.all([
      crear({
        driverId: e.conductorA,
        microrouteScheduleId: e.progA,
        vehicleId: e.vehiculoA,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }),
      crear({
        driverId: e.conductorB,
        microrouteScheduleId: e.progB,
        vehicleId: e.vehiculoA,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }),
    ]);

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    expect(await contarPorVehiculo(e.vehiculoA)).toBe(1);
  });

  it('dos solicitudes simultáneas con el mismo conductor y distinto vehículo: no hay doble reserva', async () => {
    const e = await prepararEscenario();

    const [r1, r2] = await Promise.all([
      crear({
        driverId: e.conductorA,
        microrouteScheduleId: e.progA,
        vehicleId: e.vehiculoA,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }),
      crear({
        driverId: e.conductorA,
        microrouteScheduleId: e.progB,
        vehicleId: e.vehiculoB,
        scheduledStartAt: '2027-03-01T06:00:00-05:00',
        scheduledEndAt: '2027-03-01T10:00:00-05:00',
      }),
    ]);

    expect([r1.status, r2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const filas = (await db.query(
      'SELECT count(*)::int AS total FROM assignment WHERE driver_id = $1',
      [e.conductorA],
    )) as { total: number }[];
    expect(filas[0].total).toBe(1);
  });
});
