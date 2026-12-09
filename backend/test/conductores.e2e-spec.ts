import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { issueE2eToken } from './e2e-auth';

/**
 * Registro de conductores contra PostgreSQL real: la cuenta debe existir, tener
 * el perfil DRIVER activo y no estar registrada ya como conductor.
 */
const describeConBd =
  process.env.RUN_DB_E2E === 'true' ? describe : describe.skip;
const TEST_JWT_SECRET = 'vintra-e2e-test-secret-at-least-32-characters';

describeConBd('Conductores: una fila por cuenta (e2e, PostgreSQL)', () => {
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
      [`E2EC${etiqueta}${sufijo}`, etiqueta, `${etiqueta.toLowerCase()}.${sufijo}@e2e.test`],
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

  const registrar = (userAccountId: string) =>
    api().post('/api/v1/personal/drivers').set('Authorization', `Bearer ${token}`).send({ userAccountId });

  it('registra una vez la cuenta con rol Conductor y rechaza el segundo registro', async () => {
    const id = await cuenta('Cond', ['DRIVER']);
    const creado = await registrar(id).expect(201);
    expect(creado.body).toMatchObject({ userAccountId: id, isActive: true, fullName: 'E2E Cond' });

    const listado = await api().get('/api/v1/personal/drivers').set('Authorization', `Bearer ${token}`).expect(200);
    expect(listado.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: creado.body.id, fullName: 'E2E Cond' })]));

    const repetido = await registrar(id).expect(409);
    expect(repetido.body.details).toEqual([
      expect.objectContaining({ field: 'userAccountId', reason: 'La cuenta ya está registrada como conductor.' }),
    ]);

    await api().delete(`/api/v1/personal/drivers/${creado.body.id}`).set('Authorization', `Bearer ${token}`).expect(200);
    const inactivo = await registrar(id).expect(409);
    expect(inactivo.body.details[0].reason).toContain('conductor inactivo');

    const filas = (await db.query('SELECT COUNT(*)::int AS total FROM driver WHERE user_account_id = $1', [id])) as { total: number }[];
    expect(filas[0].total).toBe(1);
  });

  it('rechaza cuentas sin el rol Conductor y cuentas inexistentes', async () => {
    const operador = await cuenta('Oper', ['OP']);
    const sinRol = await registrar(operador).expect(400);
    expect(sinRol.body.details).toEqual([
      expect.objectContaining({ field: 'userAccountId', reason: 'La cuenta no tiene el rol Conductor activo.' }),
    ]);

    const inexistente = await registrar(randomUUID()).expect(400);
    expect(inexistente.body.details[0].reason).toBe('La cuenta de usuario indicada no existe.');
  });

  it('dos registros simultáneos de la misma cuenta dejan una sola fila', async () => {
    const id = await cuenta('Par', ['DRIVER']);
    const estados = (await Promise.all([registrar(id), registrar(id)])).map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);
  });
});
