import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

@Injectable()
export class ContextoAuditoriaService {
  async setAuditContext(
    manager: EntityManager,
    actorId: string,
    requestIp: string | undefined,
  ): Promise<void> {
    await manager.query(
      `SELECT set_config('app.current_user_id', $1, true)`,
      [actorId],
    );
    await manager.query(`SELECT set_config('app.request_ip', $1, true)`, [
      requestIp ?? '',
    ]);
  }

  async setAuditContextDefensive(
    manager: EntityManager,
    actorId: string | undefined,
    requestIp: string | undefined,
  ): Promise<void> {
    if (typeof manager.query !== 'function') {
      return;
    }
    if (actorId) {
      await manager.query(
        `SELECT set_config('app.current_user_id', $1, true)`,
        [actorId],
      );
    }
    if (requestIp) {
      await manager.query(`SELECT set_config('app.request_ip', $1, true)`, [
        requestIp,
      ]);
    }
  }
}
