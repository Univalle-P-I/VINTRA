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

describe('Vehicles (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let authorization: string;
  let dataSource: DataSource;
  let vehicleId: string | undefined;
  const originalJwtSecret = process.env.JWT_SECRET;
  const plate = `V${randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase()}`;

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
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
      throw new Error('The E2E database must contain at least one user account.');
    }

    const token = app.get(JwtService).sign({
      sub: actor.id,
      roles: [roles.ADMIN],
    });
    authorization = `Bearer ${token}`;
  });

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized && vehicleId) {
        await dataSource.query('DELETE FROM vehicle WHERE id = $1', [vehicleId]);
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

  it('persists status changes, enforces transitions, and excludes disabled vehicles from assignment', async () => {
    const [vehicleType] = (await dataSource.query(
      'SELECT id FROM vehicle_type WHERE is_active = TRUE ORDER BY code LIMIT 1',
    )) as { id: string }[];
    expect(vehicleType).toBeDefined();

    const created = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({
        vehicleTypeId: vehicleType.id,
        vehicleStatus: 'AVAILABLE',
        plate,
        capacityKg: 1000,
        capacityYd3: 7,
      })
      .expect(201);

    vehicleId = created.body.id as string;
    expect(created.body).toMatchObject({
      id: vehicleId,
      vehicleStatus: 'AVAILABLE',
      plate,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
    });

    const assignableBefore = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ onlyAssignable: 'true', plate })
      .set('Authorization', authorization)
      .expect(200);
    expect(assignableBefore.body.map((vehicle: { id: string }) => vehicle.id))
      .toContain(vehicleId);

    const disabled = await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicleId}/status`)
      .set('Authorization', authorization)
      .send({
        vehicleStatus: 'OUT_OF_SERVICE',
        reason: 'Falla en el sistema de frenos',
      })
      .expect(200);

    expect(disabled.body).toMatchObject({
      vehicleStatus: 'OUT_OF_SERVICE',
      isAssignable: false,
      outOfServiceReason: 'Falla en el sistema de frenos',
    });

    const [persisted] = (await dataSource.query(
      'SELECT vehicle_status, out_of_service_reason FROM vehicle WHERE id = $1',
      [vehicleId],
    )) as { vehicle_status: string; out_of_service_reason: string }[];
    expect(persisted).toEqual({
      vehicle_status: 'OUT_OF_SERVICE',
      out_of_service_reason: 'Falla en el sistema de frenos',
    });

    const disabledDetail = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${vehicleId}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(disabledDetail.body).toMatchObject({
      vehicleStatus: 'OUT_OF_SERVICE',
      isAssignable: false,
      outOfServiceReason: 'Falla en el sistema de frenos',
    });

    const assignableWhileDisabled = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ onlyAssignable: 'true', plate })
      .set('Authorization', authorization)
      .expect(200);
    expect(assignableWhileDisabled.body).toHaveLength(0);

    await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicleId}/status`)
      .set('Authorization', authorization)
      .send({ vehicleStatus: 'AVAILABLE' })
      .expect(409);

    const stillDisabled = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${vehicleId}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(stillDisabled.body).toMatchObject({
      vehicleStatus: 'OUT_OF_SERVICE',
      isAssignable: false,
      outOfServiceReason: 'Falla en el sistema de frenos',
    });

    const maintenance = await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicleId}/status`)
      .set('Authorization', authorization)
      .send({ vehicleStatus: 'MAINTENANCE' })
      .expect(200);
    expect(maintenance.body).toMatchObject({
      vehicleStatus: 'MAINTENANCE',
      isAssignable: false,
      outOfServiceReason: null,
    });

    const available = await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicleId}/status`)
      .set('Authorization', authorization)
      .send({ vehicleStatus: 'AVAILABLE' })
      .expect(200);
    expect(available.body).toMatchObject({
      vehicleStatus: 'AVAILABLE',
      isAssignable: true,
      outOfServiceReason: null,
    });
  });
});
