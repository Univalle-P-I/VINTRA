import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { App } from 'supertest/types';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';

import { roles } from '../src/common/enums/roles.enum';
import { AppModule } from '../src/app.module';

const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';
const SEEDED_ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const SEEDED_DRIVER_ID = '00000000-0000-4000-8000-000000000003';

describe('Vehículos (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let adminAuthorization: string;
  let driverAuthorization: string;
  let vehicleTypeId: string;
  const vehicleIds: string[] = [];
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    const jwtService = app.get(JwtService);
    adminAuthorization = `Bearer ${jwtService.sign({
      sub: SEEDED_ADMIN_ID,
      roles: [roles.ADMIN],
    })}`;
    driverAuthorization = `Bearer ${jwtService.sign({
      sub: SEEDED_DRIVER_ID,
      roles: [roles.DRIVER],
    })}`;

    const typesResponse = await request(app.getHttpServer())
      .get('/api/v1/vehicle-types')
      .set('Authorization', adminAuthorization)
      .expect(200);
    const vehicleType = typesResponse.body.find(
      (type: { code: string }) => type.code === '12YD',
    );
    if (!vehicleType) {
      throw new Error('El tipo de vehículo de prueba 12YD no está sembrado.');
    }
    vehicleTypeId = vehicleType.id as string;
  });

  afterAll(async () => {
    try {
      if (app && vehicleIds.length > 0) {
        await app.get(DataSource).transaction(async (manager) => {
          await manager.query(
            `SELECT set_config('app.current_user_id', $1, true)`,
            [SEEDED_ADMIN_ID],
          );
          await manager.query(`SELECT set_config('app.request_ip', $1, true)`, [
            '127.0.0.1',
          ]);
          await manager.query(
            'DELETE FROM vehicle WHERE id = ANY($1::uuid[])',
            [vehicleIds],
          );
        });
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

  async function createVehicle(isActive = true) {
    const plateSuffix = randomUUID()
      .replaceAll('-', '')
      .slice(0, 5)
      .toUpperCase();
    const response = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', adminAuthorization)
      .send({
        vehicleTypeId,
        vehicleStatus: 'AVAILABLE',
        plate: `V${plateSuffix}`,
        capacityKg: '8500.5',
        capacityYd3: '16',
        isActive,
      })
      .expect(201);

    vehicleIds.push(response.body.id as string);
    return response.body as {
      id: string;
      plate: string;
      isActive: boolean;
      isAssignable: boolean;
    };
  }

  it('returns the operational status catalog over HTTP', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/vehicles/statuses')
      .set('Authorization', adminAuthorization)
      .expect(200);

    expect(response.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'AVAILABLE',
          allowsAssignment: true,
        }),
        expect.objectContaining({
          code: 'OUT_OF_SERVICE',
          allowsAssignment: false,
        }),
      ]),
    );
  });

  it('creates an active available vehicle as assignable', async () => {
    const vehicle = await createVehicle();
    expect(vehicle).toMatchObject({ isActive: true, isAssignable: true });
  });

  it('does not return inactive vehicles for onlyAssignable, including isActive=false', async () => {
    const activeVehicle = await createVehicle();
    const inactiveVehicle = await createVehicle(false);

    const activeCandidates = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ onlyAssignable: true, plate: activeVehicle.plate })
      .set('Authorization', adminAuthorization)
      .expect(200);
    expect(
      activeCandidates.body.map((vehicle: { id: string }) => vehicle.id),
    ).toContain(activeVehicle.id);

    const inactiveCandidates = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({
        onlyAssignable: true,
        isActive: false,
        plate: inactiveVehicle.plate,
      })
      .set('Authorization', adminAuthorization)
      .expect(200);
    expect(inactiveCandidates.body).toEqual([]);
  });

  it('persists the reason after an out-of-service status change', async () => {
    const vehicle = await createVehicle();

    await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicle.id}/status`)
      .set('Authorization', adminAuthorization)
      .send({
        vehicleStatus: 'OUT_OF_SERVICE',
        reason: 'Falla mecánica en el motor',
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          id: vehicle.id,
          vehicleStatus: 'OUT_OF_SERVICE',
          isAssignable: false,
          outOfServiceReason: 'Falla mecánica en el motor',
        });
      });

    const persistedVehicle = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${vehicle.id}`)
      .set('Authorization', adminAuthorization)
      .expect(200);
    expect(persistedVehicle.body).toMatchObject({
      vehicleStatus: 'OUT_OF_SERVICE',
      isAssignable: false,
      outOfServiceReason: 'Falla mecánica en el motor',
    });
  });

  it('forbids drivers from changing vehicle status', async () => {
    const vehicle = await createVehicle();

    await request(app.getHttpServer())
      .patch(`/api/v1/vehicles/${vehicle.id}/status`)
      .set('Authorization', driverAuthorization)
      .send({ vehicleStatus: 'OUT_OF_SERVICE', reason: 'Falla mecánica' })
      .expect(403);

    const unchangedVehicle = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${vehicle.id}`)
      .set('Authorization', adminAuthorization)
      .expect(200);
    expect(unchangedVehicle.body.vehicleStatus).toBe('AVAILABLE');
  });
});
