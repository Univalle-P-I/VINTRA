import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { App } from 'supertest/types';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { roles } from '../src/common/enums/roles.enum';
import { AppModule } from '../src/app.module';
import { issueE2eToken } from './e2e-auth';

const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';
const SEEDED_ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const SEEDED_NEIGHBORHOOD_ID = '00000000-0000-4000-8000-000000000201';
const LINE_GEOMETRY = {
  type: 'MultiLineString',
  coordinates: [
    [
      [-76.53, 3.45],
      [-76.52, 3.46],
    ],
  ],
};

describe('Rutas (e2e, PostgreSQL/PostGIS)', () => {
  let app: INestApplication<App>;
  let authorization: string;
  let macrorouteId: string | undefined;
  const originalJwtSecret = process.env.JWT_SECRET;
  const codeSuffix = randomUUID().slice(0, 8).toUpperCase();

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    const token = app.get(JwtService).sign({
      sub: SEEDED_ADMIN_ID,
      roles: [roles.ADMIN],
    });
    const token = await issueE2eToken(app, randomUUID(), roles.ADMIN);
    authorization = `Bearer ${token}`;
  });

  afterAll(async () => {
    try {
      if (app && macrorouteId) {
        await app
          .get(DataSource)
          .query('DELETE FROM macroroute WHERE id = $1', [macrorouteId]);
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

  it('creates and reads routes and ordered neighborhoods using contract fields', async () => {
    const macroResponse = await request(app.getHttpServer())
      .post('/api/v1/macrorutas')
      .set('Authorization', authorization)
      .send({
        code: `E2E-M-${codeSuffix}`,
        name: 'Macroruta E2E',
        geom: LINE_GEOMETRY,
      })
      .expect(201);

    macrorouteId = macroResponse.body.id as string;
    expect(macroResponse.body).toMatchObject({
      code: `E2E-M-${codeSuffix}`,
      name: 'Macroruta E2E',
      geom: LINE_GEOMETRY,
      isActive: true,
    });

    const macroDetail = await request(app.getHttpServer())
      .get(`/api/v1/macrorutas/${macrorouteId}`)
      .set('Authorization', authorization)
      .expect(200);

    expect(macroDetail.body).toMatchObject(macroResponse.body);
    expect(macroDetail.body).not.toHaveProperty('nombre');
    expect(macroDetail.body).not.toHaveProperty('codigo');

    const microResponse = await request(app.getHttpServer())
      .post('/api/v1/microrutas')
      .set('Authorization', authorization)
      .send({
        macrorouteId,
        code: `E2E-m-${codeSuffix}`,
        name: 'Microruta E2E',
        geom: LINE_GEOMETRY,
      })
      .expect(201);

    const microId = microResponse.body.id as string;
    expect(microResponse.body).toMatchObject({
      macrorouteId,
      code: `E2E-m-${codeSuffix}`,
      name: 'Microruta E2E',
      geom: LINE_GEOMETRY,
      isActive: true,
    });

    await request(app.getHttpServer())
      .put(`/api/v1/microrutas/${microId}/barrios`)
      .set('Authorization', authorization)
      .send({
        items: [{ neighborhoodId: SEEDED_NEIGHBORHOOD_ID, orderVisit: 1 }],
      })
      .expect(200);

    const microDetail = await request(app.getHttpServer())
      .get(`/api/v1/microrutas/${microId}`)
      .set('Authorization', authorization)
      .expect(200);

    expect(microDetail.body).toMatchObject({
      ...microResponse.body,
      neighborhoods: [
        {
          microrouteId: microId,
          neighborhoodId: SEEDED_NEIGHBORHOOD_ID,
          orderVisit: 1,
          neighborhood: {
            id: SEEDED_NEIGHBORHOOD_ID,
            name: 'Barrio Demo Norte',
            isActive: true,
          },
        },
      ],
    });
    expect(microDetail.body).not.toHaveProperty('nombre');
    expect(microDetail.body).not.toHaveProperty('barrios');

    const neighborhoodDetail = await request(app.getHttpServer())
      .get(`/api/v1/barrios/${SEEDED_NEIGHBORHOOD_ID}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(neighborhoodDetail.body).toMatchObject({
      id: SEEDED_NEIGHBORHOOD_ID,
      name: 'Barrio Demo Norte',
      isActive: true,
    });

    const createdSchedule = await request(app.getHttpServer())
      .post('/api/v1/schedules')
      .set('Authorization', authorization)
      .send({
        name: 'Turno E2E',
        microrouteId: microId,
        startTime: '06:00',
        endTime: '10:00',
        daysOfWeek: [1],
      });
    if (createdSchedule.status !== 201) {
      throw new Error(
        `No se pudo crear el horario (${createdSchedule.status}): ${JSON.stringify(createdSchedule.body)}`,
      );
    }

    const scheduleId = createdSchedule.body.id as string;
    const originalAssociationId = createdSchedule.body.days[0]
      .microrouteScheduleId as string;
    const updatedSchedule = await request(app.getHttpServer())
      .patch(`/api/v1/schedules/${scheduleId}`)
      .set('Authorization', authorization)
      .send({
        name: 'Turno E2E editado',
        startTime: '07:00',
        endTime: '11:00',
        daysOfWeek: [1, 3],
      })
      .expect(200);

    expect(updatedSchedule.body).toMatchObject({
      id: scheduleId,
      name: 'Turno E2E editado',
      microrouteId: microId,
      startTime: '07:00:00',
      endTime: '11:00:00',
      daysOfWeek: [1, 3],
    });
    expect(updatedSchedule.body.days[0].microrouteScheduleId).toBe(
      originalAssociationId,
    );

    const deactivatedSchedule = await request(app.getHttpServer())
      .delete(`/api/v1/schedules/${scheduleId}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(deactivatedSchedule.body).toMatchObject({
      id: scheduleId,
      isActive: false,
      days: updatedSchedule.body.days,
    });

    const inactiveSchedules = await request(app.getHttpServer())
      .get('/api/v1/schedules?isActive=false')
      .set('Authorization', authorization)
      .expect(200);
    expect(inactiveSchedules.body).toContainEqual(
      expect.objectContaining({ id: scheduleId, isActive: false }),
    );
  });

  it('rejects a 3D route coordinate before it reaches PostGIS', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/macrorutas')
      .set('Authorization', authorization)
      .send({
        code: `E2E-Z-${codeSuffix}`,
        name: 'Macroruta 3D inválida',
        geom: {
          type: 'MultiLineString',
          coordinates: [[[-76.53, 3.45, 20], [-76.52, 3.46]]],
        },
      })
      .expect(400);
  });
});
