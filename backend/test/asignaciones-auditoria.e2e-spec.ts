import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { App } from 'supertest/types';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { roles } from '../src/common/enums/roles.enum';
import { AppModule } from '../src/app.module';

const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';

const DRIVER_ID = '00000000-0000-4000-8000-000000000d02';
const AVAILABILITY_SEARCH_WEEKS = 5200;

async function findUnusedAvailabilityRange(
  dataSource: DataSource,
  crewMemberIds: string[],
) {
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const dayMs = 24 * 60 * 60 * 1000;
  const baseMonday = Date.UTC(2027, 0, 4);
  const firstWeek =
    Number.parseInt(randomUUID().replace(/-/g, '').slice(0, 8), 16) %
    AVAILABILITY_SEARCH_WEEKS;

  // PUT replaces the requested range; use a Monday without existing windows.
  for (
    let offset = 0;
    offset < AVAILABILITY_SEARCH_WEEKS;
    offset += 1
  ) {
    const monday = new Date(
      baseMonday +
        ((firstWeek + offset) % AVAILABILITY_SEARCH_WEEKS) * weekMs,
    );
    const date = monday.toISOString().slice(0, 10);
    const nextDate = new Date(monday.getTime() + dayMs)
      .toISOString()
      .slice(0, 10);
    const from = `${date}T00:00:00-05:00`;
    const to = `${nextDate}T00:00:00-05:00`;
    const overlap = await dataSource.query(
      `SELECT 1
       FROM staff_availability
       WHERE (driver_id = $1 OR crew_member_id = ANY($2::uuid[]))
       AND start_at < $4
       AND end_at > $3
       LIMIT 1`,
      [DRIVER_ID, crewMemberIds, from, to],
    );

    if (overlap.length === 0) {
      return { date, from, to };
    }
  }

  throw new Error('No se encontró un lunes libre para los recursos de prueba.');
}

const GEOMETRY = {
  type: 'MultiLineString',
  coordinates: [
    [
      [-76.53, 3.45],
      [-76.52, 3.46],
    ],
  ],
};

describe('Auditoría de asignaciones (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let authorization: string;
  let actorId: string;

  let macrorouteId: string | undefined;
  let scheduleId: string | undefined;
  let vehicleId: string | undefined;
  let assignmentId: string | undefined;
  let crewMemberIds: string[] = [];
  let availabilityStartAt: string | undefined;
  let availabilityEndAt: string | undefined;

  const originalJwtSecret = process.env.JWT_SECRET;
  const suffix = randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase();

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;

    const moduleFixture: TestingModule =
      await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    dataSource = app.get(DataSource);

    const [actor] = (await dataSource.query(
      'SELECT id FROM user_account ORDER BY id LIMIT 1',
    )) as { id: string }[];

    if (!actor) {
      throw new Error('La base E2E necesita un usuario semilla.');
    }

    actorId = actor.id;

    const token = app.get(JwtService).sign({
      sub: actorId,
      roles: [roles.ADMIN],
    });

    authorization = `Bearer ${token}`;
  });

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized) {
        if (assignmentId) {
          await dataSource.query(
            'DELETE FROM assignment WHERE id = $1',
            [assignmentId],
          );
        }

        if (availabilityStartAt && availabilityEndAt) {
          await dataSource.query(
            `DELETE FROM staff_availability
             WHERE driver_id = $1
             AND start_at = $2
             AND end_at = $3`,
            [DRIVER_ID, availabilityStartAt, availabilityEndAt],
          );

          if (crewMemberIds.length > 0) {
            await dataSource.query(
              `DELETE FROM staff_availability
               WHERE crew_member_id = ANY($1::uuid[])
               AND start_at = $2
               AND end_at = $3`,
              [crewMemberIds, availabilityStartAt, availabilityEndAt],
            );
          }
        }

        if (scheduleId) {
          await dataSource.query(
            'DELETE FROM microroute_schedule WHERE schedule_id = $1',
            [scheduleId],
          );

          await dataSource.query(
            'DELETE FROM schedule WHERE id = $1',
            [scheduleId],
          );
        }

        if (vehicleId) {
          await dataSource.query(
            'DELETE FROM vehicle WHERE id = $1',
            [vehicleId],
          );
        }

        if (macrorouteId) {
          await dataSource.query(
            'DELETE FROM macroroute WHERE id = $1',
            [macrorouteId],
          );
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
  });

  it('registra CREATE y UPDATE y permite consultar el historial', async () => {
    // 1. Obtener integrantes activos de la cuadrilla del conductor.
    const members = (await dataSource.query(
      `SELECT id
       FROM crew_member
       WHERE crew_id = (
         SELECT crew_id FROM driver WHERE id = $1
       )
       AND is_active = TRUE
       ORDER BY id`,
      [DRIVER_ID],
    )) as { id: string }[];

    crewMemberIds = members.map((member) => member.id);
    const availabilityRange = await findUnusedAvailabilityRange(
      dataSource,
      crewMemberIds,
    );
    const scheduledStartAt = `${availabilityRange.date}T08:30:00-05:00`;
    const scheduledEndAt = `${availabilityRange.date}T09:30:00-05:00`;
    const availabilityWindow = {
      startAt: `${availabilityRange.date}T08:00:00-05:00`,
      endAt: `${availabilityRange.date}T10:00:00-05:00`,
      isAvailable: true,
    };
    availabilityStartAt = availabilityWindow.startAt;
    availabilityEndAt = availabilityWindow.endAt;

    // 2. Crear macroruta.
    const macro = await request(app.getHttpServer())
      .post('/api/v1/macrorutas')
      .set('Authorization', authorization)
      .send({
        code: `E2E-M-${suffix}`,
        name: 'Macroruta auditoria',
        geom: GEOMETRY,
      })
      .expect(201);

    macrorouteId = macro.body.id;

    // 3. Crear microruta.
    const micro = await request(app.getHttpServer())
      .post('/api/v1/microrutas')
      .set('Authorization', authorization)
      .send({
        macrorouteId,
        code: `E2E-m-${suffix}`,
        name: 'Microruta auditoria',
        geom: GEOMETRY,
      })
      .expect(201);

    const microrouteId = micro.body.id as string;

    // 4. Crear horario para el lunes.
    const schedule = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', authorization)
      .send({
        name: 'E2E Auditoria',
        microrouteId,
        startTime: '08:00',
        endTime: '10:00',
        daysOfWeek: [1],
      })
      .expect(201);

    scheduleId = schedule.body.id;

    // 5. Obtener el vínculo microruta-horario.
    const [link] = (await dataSource.query(
      `SELECT id
       FROM microroute_schedule
       WHERE schedule_id = $1
       AND microroute_id = $2
       AND day_of_week = 1`,
      [scheduleId, microrouteId],
    )) as { id: string }[];

    expect(link).toBeDefined();

    // 6. Crear vehículo disponible.
    const [vehicleType] = (await dataSource.query(
      `SELECT id
       FROM vehicle_type
       WHERE is_active = TRUE
       ORDER BY code
       LIMIT 1`,
    )) as { id: string }[];

    expect(vehicleType).toBeDefined();

    const vehicle = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({
        vehicleTypeId: vehicleType.id,
        vehicleStatus: 'AVAILABLE',
        plate: `V${suffix}`,
        capacityKg: 1000,
        capacityYd3: 7,
      })
      .expect(201);

    vehicleId = vehicle.body.id;

    // 7. Registrar disponibilidad del conductor.
    await request(app.getHttpServer())
      .put(`/api/v1/drivers/${DRIVER_ID}/availability`)
      .query({ from: availabilityRange.from, to: availabilityRange.to })
      .set('Authorization', authorization)
      .send({
        driverId: DRIVER_ID,
        windows: [availabilityWindow],
      })
      .expect(200);

    // 8. Registrar disponibilidad de cada integrante activo.
    for (const crewMemberId of crewMemberIds) {
      await request(app.getHttpServer())
        .put(`/api/v1/crew-members/${crewMemberId}/availability`)
        .query({ from: availabilityRange.from, to: availabilityRange.to })
        .set('Authorization', authorization)
        .send({
          crewMemberId,
          windows: [availabilityWindow],
        })
        .expect(200);
    }

    // 9. Crear asignación.
    const created = await request(app.getHttpServer())
      .post('/api/v1/assignments')
      .set('Authorization', authorization)
      .send({
        driverId: DRIVER_ID,
        microrouteScheduleId: link.id,
        vehicleId,
        scheduledStartAt,
        scheduledEndAt,
      })
      .expect(201);

    assignmentId = created.body.id;

    expect(assignmentId).toBeDefined();
    expect(created.body.assignmentStatus).toBe('SCHEDULED');

    // 10. Comprobar registro CREATE.
    const createdHistory = await request(app.getHttpServer())
      .get(`/api/v1/assignments/${assignmentId}/history`)
      .set('Authorization', authorization)
      .expect(200);

    const driverToken = app.get(JwtService).sign({
      sub: actorId,
      roles: [roles.DRIVER],
    });
    await request(app.getHttpServer())
      .get(`/api/v1/assignments/${assignmentId}/history`)
      .set('Authorization', `Bearer ${driverToken}`)
      .expect(403);

    const createLogs = createdHistory.body.filter(
      (entry: { action: string }) => entry.action === 'CREATE',
    );

    expect(createLogs).toHaveLength(1);
    const [createLog] = createLogs;
    expect(createLog).toBeDefined();
    expect(createLog.actorId).toBe(actorId);
    expect(createLog.entityId).toBe(assignmentId);
    expect(createLog.createdAt).toBe(
      new Date(createLog.createdAt).toISOString(),
    );
    expect(createLog.old).toBeNull();
    expect(createLog.new).toMatchObject({
      id: assignmentId,
      driver_id: DRIVER_ID,
      microroute_schedule_id: link.id,
      vehicle_id: vehicleId,
      assignment_status: 'SCHEDULED',
    });

    // 11. Actualizar asignación: SCHEDULED -> CANCELLED.
    const updateResponse = await request(app.getHttpServer())
      .patch(`/api/v1/assignments/${assignmentId}`)
      .set('Authorization', authorization)
      .send({
        assignmentStatus: 'CANCELLED',
      });

    expect(updateResponse.status).toBe(200);

    // 12. Consultar historial actualizado.
    const history = await request(app.getHttpServer())
      .get(`/api/v1/assignments/${assignmentId}/history`)
      .set('Authorization', authorization)
      .expect(200);

    const updateLogs = history.body.filter(
      (entry: { action: string }) => entry.action === 'UPDATE',
    );

    expect(updateLogs).toHaveLength(1);
    const [updateLog] = updateLogs;
    expect(updateLog).toBeDefined();
    expect(updateLog.actorId).toBe(actorId);
    expect(updateLog.entityId).toBe(assignmentId);
    expect(updateLog.createdAt).toBe(
      new Date(updateLog.createdAt).toISOString(),
    );
    expect(updateLog.old).toMatchObject({ assignment_status: 'SCHEDULED' });
    expect(updateLog.new).toMatchObject({ assignment_status: 'CANCELLED' });
    expect(Date.parse(createLog.createdAt)).toBeLessThanOrEqual(
      Date.parse(updateLog.createdAt),
    );

    expect(
      history.body.map((entry: { action: string }) => entry.action),
    ).toEqual(['CREATE', 'UPDATE']);

    // 13. Confirmar estado final persistido.
    const [persisted] = (await dataSource.query(
      'SELECT assignment_status FROM assignment WHERE id = $1',
      [assignmentId],
    )) as { assignment_status: string }[];

    expect(persisted.assignment_status).toBe('CANCELLED');
  });
});
