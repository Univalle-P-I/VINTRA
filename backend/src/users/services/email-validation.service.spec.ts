import { EmailValidationService } from './email-validation.service';

describe('EmailValidationService', () => {
  it('genera un token aleatorio y guarda el correo con el hash', async () => {
    const tokenRepository = {
      update: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      query: jest.fn().mockResolvedValue([{ id: 'user-1' }]),
      getRepository: jest.fn(() => tokenRepository),
    };
    const repository = {
      manager: {
        transaction: jest.fn((work) => work(manager)),
      },
    };
    const service = new EmailValidationService(repository as any);

    const token = await service.saveHashEmailToken(
      'user-1',
      ' ADA@EXAMPLE.COM ',
      '10.0.0.1',
    );
    const saved = tokenRepository.create.mock.calls[0][0];
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(service.hashEmailToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.email).toBe('ada@example.com');
    expect(saved.tokenHash).not.toBe(token);
  });

  it('consume el token válido y verifica el correo una sola vez', async () => {
    const manager = {
      query: jest
        .fn()
        .mockResolvedValueOnce([
          {
            id: 'token-1',
            user_account_id: 'user-1',
            email: 'ada@example.com',
          },
        ])
        .mockResolvedValue(undefined),
      transaction: jest.fn(async (work) => work(manager)),
    };
    const service = new EmailValidationService({ manager } as any);

    await expect(service.validateEmailToken('raw-token')).resolves.toBe(true);
    expect(manager.query.mock.calls[0][1][0]).toMatch(/^[a-f0-9]{64}$/);
    expect(manager.query.mock.calls[1][1]).toEqual([
      expect.any(Date),
      'token-1',
    ]);
    expect(manager.query.mock.calls[2][1]).toEqual([
      'ada@example.com',
      expect.any(Date),
      'user-1',
    ]);
  });

  it('rechaza tokens inexistentes, usados o vencidos', async () => {
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (work) => work(manager)),
    };
    const service = new EmailValidationService({ manager } as any);
    await expect(service.validateEmailToken('invalid')).resolves.toBe(false);
    expect(manager.query).toHaveBeenCalledTimes(1);
  });
});
