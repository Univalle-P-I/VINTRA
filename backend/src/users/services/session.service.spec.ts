import { SessionService } from './session.service';

describe('SessionService', () => {
  function build() {
    const queryBuilder = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ id: 'session-1' }),
    };
    const repository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'session-1' })),
      update: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => queryBuilder),
    };
    return {
      service: new SessionService(repository as any),
      repository,
      queryBuilder,
    };
  }

  it('crea una sesión con token aleatorio y almacena solo el hash', async () => {
    const { service, repository } = build();
    const result = await service.createSession('user-1', '10.0.0.1', 7);
    const session = repository.create.mock.calls[0][0];

    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(session.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(session.tokenHash).not.toBe(result.refreshToken);
    expect(session.userAccountId).toBe('user-1');
  });

  it('valida únicamente tokens activos no vencidos', async () => {
    const { service, queryBuilder } = build();
    await expect(service.validateToken('raw-refresh-token')).resolves.toBe(true);
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'session.tokenHash = :tokenHash',
      { tokenHash: expect.stringMatching(/^[a-f0-9]{64}$/) },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'session.isActive = true',
    );
  });

  it('revoca sesiones por usuario o token', async () => {
    const { service, repository } = build();
    await service.revokeAllTokens('user-1');
    await service.revokeToken('raw-refresh-token');
    expect(repository.update).toHaveBeenCalledTimes(2);
    expect(repository.update.mock.calls[0][0]).toEqual({
      userAccountId: 'user-1',
      isActive: true,
    });
    expect(repository.update.mock.calls[1][0].tokenHash).toMatch(
      /^[a-f0-9]{64}$/,
    );
  });
});
