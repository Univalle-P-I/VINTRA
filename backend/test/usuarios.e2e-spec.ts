import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { issueE2eToken } from './e2e-auth';

/**
 * Reglas de acceso de administración y roles de las cuentas contra PostgreSQL
 * real: autodesactivación, `roles` en las respuestas y `DELETE /users/{id}/profiles/{role}`.
 */
const describeConBd =
  process.env.RUN_DB_E2E === 'true' ? describe : describe.skip;
const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';

describeConBd('Usuarios: administradores y roles (e2e, PostgreSQL)', () => {
  let app: INestApplication<App>;
  let db: DataSource;
  let token: string;
  let adminId: string;
  const originalJwtSecret = process.env.JWT_SECRET;
  const sufijo = randomUUID().replace(/-/g, '').slice(0, 8);
  const usuarios: string[] = [];
  const cuadrillas: string[] = [];

  async function insertar(sql: string, params: unknown[]): Promise<string> {
    const filas = (await db.query(sql, params)) as { id: string }[];
    return filas[0].id;
  }

  async function cuenta(etiqueta: string, roles: string[]): Promise<string> {
    const id = await insertar(
      `INSERT INTO user_account (user_status, document_type, document_id, pwd_hash, first_name, last_name, email)
       VALUES ('ACTIVE', 'CC', $1, 'x', 'E2E', $2, $3) RETURNING id`,
      [`E2EU${etiqueta}${sufijo}`, etiqueta, `${etiqueta.toLowerCase()}.${sufijo}@e2e.test`],
    );
    usuarios.push(id);
    for (const role of roles) {
      await db.query(
        'INSERT INTO profile (user_account_id, user_role, is_active) VALUES ($1, $2, TRUE)',
        [id, role],
      );
    }
    return id;
  }

  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    process.env.JWT_SECRET ??= TEST_JWT_SECRET;
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
    db = app.get(DataSource);

    adminId = await cuenta('Admin', []);
    token = await issueE2eToken(app, adminId, 'ADMIN');
  }, 30000);

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        await db.query('DELETE FROM driver WHERE user_account_id = ANY($1)', [usuarios]);
        await db.query('DELETE FROM crew WHERE id = ANY($1)', [cuadrillas]);
        await db.query('DELETE FROM user_account WHERE id = ANY($1)', [usuarios]);
      }
      await app?.close();
    } finally {
      if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it('rechaza desactivar la propia cuenta con 409 y permite desactivar a otro administrador', async () => {
    const propia = await api()
      .patch(`/api/v1/users/${adminId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ userStatus: 'INACTIVE' })
      .expect(409);
    expect(propia.body.details).toEqual([
      expect.objectContaining({ field: 'userStatus', reason: 'No puedes desactivar tu propia cuenta.' }),
    ]);

    await api()
      .patch(`/api/v1/users/${adminId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ phone: '3100000000' })
      .expect(200);

    const otro = await cuenta('Otro', ['ADMIN']);
    const respuesta = await api()
      .patch(`/api/v1/users/${otro}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isActive: false })
      .expect(200);
    expect(respuesta.body).toMatchObject({ id: otro, isActive: false, roles: ['ADMIN'] });
  });

  it('devuelve todos los roles activos en el listado y en el detalle', async () => {
    const id = await cuenta('Varios', ['OP', 'DRIVER']);
    const detalle = await api()
      .get(`/api/v1/users/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(detalle.body).toMatchObject({ userRole: 'OP', roles: ['OP', 'DRIVER'] });

    const listado = await api()
      .get('/api/v1/users')
      .query({ q: `E2EUVarios${sufijo}` })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(listado.body).toEqual([expect.objectContaining({ id, userRole: 'OP', roles: ['OP', 'DRIVER'] })]);
  });

  it('quita roles respetando el conductor activo, el último rol y el rol propio', async () => {
    const id = await cuenta('Quitar', ['OP', 'DRIVER']);
    const cuadrilla = await insertar('INSERT INTO crew (name) VALUES ($1) RETURNING id', [`E2E ${sufijo}`]);
    cuadrillas.push(cuadrilla);
    await db.query('INSERT INTO driver (user_account_id, crew_id) VALUES ($1, $2)', [id, cuadrilla]);
    const quitar = (userId: string, role: string) =>
      api().delete(`/api/v1/users/${userId}/profiles/${role}`).set('Authorization', `Bearer ${token}`);

    const conConductor = await quitar(id, 'DRIVER').expect(409);
    expect(conConductor.body.details[0].reason).toContain('conductor activo');

    await db.query('UPDATE driver SET is_active = FALSE WHERE user_account_id = $1', [id]);
    const quitado = await quitar(id, 'DRIVER').expect(200);
    expect(quitado.body).toMatchObject({ userAccountId: id, userRole: 'DRIVER', isActive: false });

    await quitar(id, 'DRIVER').expect(404);
    const ultimo = await quitar(id, 'OP').expect(409);
    expect(ultimo.body.details[0].reason).toBe('La cuenta debe conservar al menos un rol.');

    await db.query('INSERT INTO profile (user_account_id, user_role, is_active) VALUES ($1, $2, TRUE)', [adminId, 'OP']);
    const propio = await quitar(adminId, 'ADMIN').expect(409);
    expect(propio.body.details[0].reason).toBe('No puedes quitarte el rol de administrador.');

    await quitar(id, 'SUPERADMIN').expect(400);

    const detalle = await api().get(`/api/v1/users/${id}`).set('Authorization', `Bearer ${token}`).expect(200);
    expect(detalle.body.roles).toEqual(['OP']);
  });
});
