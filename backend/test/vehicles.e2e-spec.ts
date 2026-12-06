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
  let vehicleTypeId: string;
  const vehicleIds: string[] = [];
  const originalJwtSecret = process.env.JWT_SECRET;

  function newPlate(): string {
    return `V${randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase()}`;
  }

  async function createVehicle(
    values: Partial<{
      vehicleStatus: string;
      plate: string;
      capacityKg: number;
      capacityYd3: number;
      isActive: boolean;
      reason: string;
    }> = {},
  ) {
    const payload = {
      vehicleTypeId,
      vehicleStatus: 'AVAILABLE',
      plate: newPlate(),
      capacityKg: 1000,
      capacityYd3: 7,
      ...values,
    };
    const created = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send(payload)
      .expect(201);
    vehicleIds.push(created.body.id as string);
    return { payload, vehicle: created.body };
  }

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
      throw new Error(
        'The E2E database must contain at least one user account.',
      );
    }

    const [vehicleType] = (await dataSource.query(
      'SELECT id FROM vehicle_type WHERE is_active = TRUE ORDER BY code LIMIT 1',
    )) as { id: string }[];
    if (!vehicleType) {
      throw new Error('The E2E database must contain an active vehicle type.');
    }
    vehicleTypeId = vehicleType.id;

    const token = app.get(JwtService).sign({
      sub: actor.id,
      roles: [roles.ADMIN],
    });
    authorization = `Bearer ${token}`;
  });

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized && vehicleIds.length > 0) {
        await dataSource.query(
          'DELETE FROM vehicle WHERE id = ANY($1::uuid[])',
          [vehicleIds],
        );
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

  it('registers a valid vehicle and returns it in lookup and listing', async () => {
    const { vehicle, payload } = await createVehicle();
    expect(vehicle).toMatchObject({
      id: expect.any(String),
      vehicleStatus: 'AVAILABLE',
      plate: payload.plate,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
    });

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${vehicle.id}`)
      .set('Authorization', authorization)
      .expect(200);
    expect(detail.body).toMatchObject({
      id: vehicle.id,
      plate: payload.plate,
      capacityKg: 1000,
      capacityYd3: 7,
    });

    const listed = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ plate: payload.plate })
      .set('Authorization', authorization)
      .expect(200);
    expect(listed.body.map((item: { id: string }) => item.id)).toContain(
      vehicle.id,
    );
  });

  it('reports a duplicate plate as a conflict without creating another vehicle', async () => {
    const { payload } = await createVehicle();
    const duplicate = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send(payload)
      .expect(409);

    expect(duplicate.body).toMatchObject({
      statusCode: 409,
      code: 'CONFLICT',
      details: [],
    });
    const matches = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ plate: payload.plate })
      .set('Authorization', authorization)
      .expect(200);
    expect(matches.body).toHaveLength(1);
  });

  it('rejects missing required fields using the API validation response', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({})
      .expect(400);

    expect(response.body).toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
    });
    expect(
      response.body.details.map((detail: { field: string }) => detail.field),
    ).toEqual(
      expect.arrayContaining([
        'vehicleTypeId',
        'vehicleStatus',
        'plate',
        'capacityKg',
        'capacityYd3',
      ]),
    );
  });

  it('rejects invalid plate formats and negative capacities', async () => {
    const invalidPlate = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({
        vehicleTypeId,
        vehicleStatus: 'AVAILABLE',
        plate: 'TOO-LONG',
        capacityKg: 1,
        capacityYd3: 1,
      })
      .expect(400);
    expect(invalidPlate.body.code).toBe('VALIDATION_ERROR');
    expect(invalidPlate.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'plate' })]),
    );

    const negativeCapacity = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({
        vehicleTypeId,
        vehicleStatus: 'AVAILABLE',
        plate: newPlate(),
        capacityKg: -1,
        capacityYd3: 1,
      })
      .expect(400);
    expect(negativeCapacity.body.code).toBe('VALIDATION_ERROR');
    expect(negativeCapacity.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'capacityKg' }),
      ]),
    );

    const invalidStatus = await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .set('Authorization', authorization)
      .send({
        vehicleTypeId,
        vehicleStatus: 'FLYING',
        plate: newPlate(),
        capacityKg: 1,
        capacityYd3: 1,
      })
      .expect(400);
    expect(invalidStatus.body.code).toBe('VALIDATION_ERROR');
    expect(invalidStatus.body.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'vehicleStatus' }),
      ]),
    );
  });

  it('returns the established not-found response for an unknown vehicle', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/vehicles/${randomUUID()}`)
      .set('Authorization', authorization)
      .expect(404);
    expect(response.body).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      details: [],
    });
  });

  it('persists status changes, enforces transitions, and excludes disabled vehicles from assignment', async () => {
    const { vehicle: created } = await createVehicle();
    const vehicleId = created.id as string;

    const assignableBefore = await request(app.getHttpServer())
      .get('/api/v1/vehicles')
      .query({ onlyAssignable: 'true', plate: created.plate })
      .set('Authorization', authorization)
      .expect(200);
    expect(
      assignableBefore.body.map((vehicle: { id: string }) => vehicle.id),
    ).toContain(vehicleId);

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
      .query({ onlyAssignable: 'true', plate: created.plate })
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

  it('maps database unique, foreign-key, and check violations to expected constraints', async () => {
    const { payload } = await createVehicle();
    const duplicateInsert = dataSource.transaction((manager) =>
      manager.query(
        `INSERT INTO vehicle
          (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', $2, 0, 0)`,
        [vehicleTypeId, payload.plate],
      ),
    );
    await expect(duplicateInsert).rejects.toMatchObject({
      driverError: { code: '23505', constraint: 'uq_vehicle_plate' },
    });

    const invalidForeignKey = dataSource.transaction((manager) =>
      manager.query(
        `INSERT INTO vehicle
          (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', $2, 0, 0)`,
        [randomUUID(), newPlate()],
      ),
    );
    await expect(invalidForeignKey).rejects.toMatchObject({
      driverError: { code: '23503', constraint: 'fk_vehicle_vehicle_type' },
    });

    const negativeCapacity = dataSource.transaction((manager) =>
      manager.query(
        `INSERT INTO vehicle
          (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', $2, -1, 0)`,
        [vehicleTypeId, newPlate()],
      ),
    );
    await expect(negativeCapacity).rejects.toMatchObject({
      driverError: { code: '23514', constraint: 'ck_vehicle_capacity_kg' },
    });

    const negativeVolume = dataSource.transaction((manager) =>
      manager.query(
        `INSERT INTO vehicle
          (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', $2, 0, -1)`,
        [vehicleTypeId, newPlate()],
      ),
    );
    await expect(negativeVolume).rejects.toMatchObject({
      driverError: { code: '23514', constraint: 'ck_vehicle_capacity_yd3' },
    });

    const missingRequiredColumn = dataSource.transaction((manager) =>
      manager.query(
        `INSERT INTO vehicle
          (vehicle_type_id, vehicle_status, plate, capacity_kg, capacity_yd3)
         VALUES ($1, 'AVAILABLE', NULL, 0, 0)`,
        [vehicleTypeId],
      ),
    );
    await expect(missingRequiredColumn).rejects.toMatchObject({
      driverError: { code: '23502', column: 'plate' },
    });
  });
});
