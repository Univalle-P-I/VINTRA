import type { EntityManager } from 'typeorm';
import { ContextoAuditoriaService } from './contexto-auditoria.service';

describe('ContextoAuditoriaService', () => {
  let service: ContextoAuditoriaService;
  let query: jest.Mock;
  let manager: EntityManager;

  beforeEach(() => {
    service = new ContextoAuditoriaService();
    query = jest.fn().mockResolvedValue([]);
    manager = { query } as EntityManager;
  });

  describe('setAuditContext', () => {
    it('sets actor and request IP in order with the exact SQL and parameters', async () => {
      await service.setAuditContext(manager, 'user-1', '127.0.0.1');

      expect(query).toHaveBeenNthCalledWith(
        1,
        `SELECT set_config('app.current_user_id', $1, true)`,
        ['user-1'],
      );
      expect(query).toHaveBeenNthCalledWith(
        2,
        `SELECT set_config('app.request_ip', $1, true)`,
        ['127.0.0.1'],
      );
      expect(query).toHaveBeenCalledTimes(2);
    });

    it.each([undefined, ''])(
      'sets an empty request IP when the value is %s',
      async (requestIp) => {
        await service.setAuditContext(manager, 'user-1', requestIp);

        expect(query).toHaveBeenNthCalledWith(
          1,
          `SELECT set_config('app.current_user_id', $1, true)`,
          ['user-1'],
        );
        expect(query).toHaveBeenNthCalledWith(
          2,
          `SELECT set_config('app.request_ip', $1, true)`,
          [''],
        );
        expect(query).toHaveBeenCalledTimes(2);
      },
    );
  });

  describe('setAuditContextDefensive', () => {
    it('sets both values when both are truthy', async () => {
      await service.setAuditContextDefensive(
        manager,
        'user-1',
        '127.0.0.1',
      );

      expect(query).toHaveBeenNthCalledWith(
        1,
        `SELECT set_config('app.current_user_id', $1, true)`,
        ['user-1'],
      );
      expect(query).toHaveBeenNthCalledWith(
        2,
        `SELECT set_config('app.request_ip', $1, true)`,
        ['127.0.0.1'],
      );
      expect(query).toHaveBeenCalledTimes(2);
    });

    it('sets only the request IP when the actor ID is absent', async () => {
      await service.setAuditContextDefensive(
        manager,
        undefined,
        '127.0.0.1',
      );

      expect(query).toHaveBeenCalledTimes(1);
      expect(query).toHaveBeenCalledWith(
        `SELECT set_config('app.request_ip', $1, true)`,
        ['127.0.0.1'],
      );
    });

    it('sets only the actor ID when the request IP is absent', async () => {
      await service.setAuditContextDefensive(manager, 'user-1', undefined);

      expect(query).toHaveBeenCalledTimes(1);
      expect(query).toHaveBeenCalledWith(
        `SELECT set_config('app.current_user_id', $1, true)`,
        ['user-1'],
      );
    });

    it('does not set values when both are empty', async () => {
      await service.setAuditContextDefensive(manager, '', '');

      expect(query).not.toHaveBeenCalled();
    });

    it('returns without querying when manager.query is absent', async () => {
      const managerWithoutQuery = Object.create(null) as EntityManager;

      await expect(
        service.setAuditContextDefensive(
          managerWithoutQuery,
          'user-1',
          '127.0.0.1',
        ),
      ).resolves.toBeUndefined();
    });
  });
});
