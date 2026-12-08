import { createHash, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';

/** Creates database-backed credentials required by the production JWT strategy. */
export async function issueE2eToken(
  app: INestApplication,
  userId: string,
  role: string,
): Promise<string> {
  const dataSource = app.get(DataSource);
  const jwt = app.get(JwtService);

  await dataSource.query(
    `INSERT INTO user_account
       (id, user_status, document_type, document_id, pwd_hash, first_name, last_name, is_active)
     VALUES ($1, 'ACTIVE', 'CC', $2, 'e2e-only', 'E2E', 'Test', TRUE)
     ON CONFLICT (id) DO UPDATE SET user_status = 'ACTIVE', is_active = TRUE`,
    [userId, `E2E-${userId.replace(/-/g, '').slice(-16)}`],
  );
  await dataSource.query(
    `INSERT INTO profile (user_account_id, user_role, is_active)
     SELECT $1, $2, TRUE
     WHERE NOT EXISTS (
       SELECT 1 FROM profile WHERE user_account_id = $1 AND user_role = $2 AND is_active = TRUE
     )`,
    [userId, role],
  );

  const refreshToken = randomUUID();
  const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
  const [{ id: sid }] = (await dataSource.query(
    `INSERT INTO session (user_account_id, token_hash, request_ip, is_active, expires_at)
     VALUES ($1, $2, '127.0.0.1', TRUE, NOW() + INTERVAL '1 hour') RETURNING id`,
    [userId, tokenHash],
  )) as { id: string }[];

  return jwt.sign({ sub: userId, roles: [role], sid });
}
