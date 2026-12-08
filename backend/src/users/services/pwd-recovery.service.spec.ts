import { UnauthorizedException } from '@nestjs/common';
import { PasswordHasherService } from '../../common/security/password-hasher.service';
import { PwdRecoveryService } from './pwd-recovery.service';

describe('PwdRecoveryService', () => {
  const defaultConfig = { get: (_key: string, fallback: number) => fallback };

  it('genera un enlace con token aleatorio y guarda únicamente su hash', async () => {
    const resetRepository = {
      update: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'user-1' }])
        .mockResolvedValueOnce([{ rate_limited: false }]),
      getRepository: jest.fn(() => resetRepository),
    };
    const service = new PwdRecoveryService(
      {} as any,
      {} as PasswordHasherService,
      defaultConfig as any,
    );

    const token = await service.createToken('user-1', '10.0.0.1', manager as any);
    const saved = resetRepository.create.mock.calls[0][0];
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(saved.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.tokenHash).not.toBe(token);
    expect(saved).toMatchObject({
      userAccountId: 'user-1',
      requestIp: '10.0.0.1',
      isActive: true,
    });
  });

  it('limita el envío usando el cooldown configurable', async () => {
    const manager = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'user-1' }])
        .mockResolvedValueOnce([{ rate_limited: true }]),
      getRepository: jest.fn(),
    };
    const service = new PwdRecoveryService(
      {} as any,
      {} as PasswordHasherService,
      {
        get: (key: string, fallback: number) =>
          key === 'AUTH_PASSWORD_RESET_COOLDOWN_SECONDS' ? 45 : fallback,
      } as any,
    );

    await expect(
      service.createToken('user-1', undefined, manager as any),
    ).resolves.toBeNull();
    expect(manager.query.mock.calls[1][1]).toEqual(['user-1', 45]);
    expect(manager.getRepository).not.toHaveBeenCalled();
  });

  it('no crea un token si el correo o el estado ya no coinciden al bloquear la cuenta', async () => {
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      getRepository: jest.fn(),
    };
    const service = new PwdRecoveryService(
      {} as any,
      {} as PasswordHasherService,
      defaultConfig as any,
    );

    await expect(
      service.createToken(
        'user-1',
        '10.0.0.1',
        manager as any,
        'old@example.test',
      ),
    ).resolves.toBeNull();

    expect(manager.query).toHaveBeenCalledTimes(1);
    expect(manager.query.mock.calls[0][0]).toContain('LOWER(email) = LOWER($2)');
    expect(manager.query.mock.calls[0][0]).toContain("user_status = 'ACTIVE'");
    expect(manager.query.mock.calls[0][0]).toContain('FOR UPDATE');
    expect(manager.query.mock.calls[0][1]).toEqual(['user-1', 'old@example.test']);
    expect(manager.getRepository).not.toHaveBeenCalled();
  });

  it('consume cambia la contraseña y revoca las sesiones con hash del token', async () => {
    const token = 'one-time-reset-token';
    const manager = {
      query: jest
        .fn()
        .mockResolvedValueOnce([
          { user_account_id: 'user-1' },
        ])
        .mockResolvedValueOnce([{ id: 'user-1' }])
        .mockResolvedValueOnce([
          { id: 'reset-1', user_account_id: 'user-1' },
        ])
        .mockResolvedValue(undefined),
      transaction: jest.fn(async (work) => work(manager)),
    };
    const hasher = { hash: jest.fn().mockResolvedValue('password-hash') };
    const service = new PwdRecoveryService(
      { manager } as any,
      hasher as any,
      defaultConfig as any,
    );

    await service.consume(token, 'NewPassword1!');
    expect(manager.query.mock.calls[0][1][0]).toMatch(/^[a-f0-9]{64}$/);
    expect(manager.query.mock.calls[1][1]).toEqual(['user-1']);
    expect(manager.query.mock.calls[1][0]).toContain("user_status = 'ACTIVE'");
    expect(manager.query.mock.calls[2][1]).toEqual([
      manager.query.mock.calls[0][1][0],
      'user-1',
    ]);
    expect(manager.query.mock.calls[3][1]).toEqual([
      expect.any(Date),
      'reset-1',
    ]);
    expect(manager.query.mock.calls[4][1]).toEqual([
      'password-hash',
      expect.any(Date),
      'user-1',
    ]);
    expect(manager.query.mock.calls[5][1]).toEqual([
      expect.any(Date),
      'user-1',
    ]);
  });

  it('rechaza consumir un token si la cuenta está desactivada', async () => {
    const manager = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ user_account_id: 'user-1' }])
        .mockResolvedValueOnce([]),
      transaction: jest.fn(async (work) => work(manager)),
    };
    const passwordHasher = { hash: jest.fn() };
    const service = new PwdRecoveryService(
      { manager } as any,
      passwordHasher as any,
      defaultConfig as any,
    );

    await expect(service.consume('disabled-account-token', 'NewPassword1!'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(manager.query.mock.calls[1][0]).toContain("user_status = 'ACTIVE'");
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });

  it('rechaza un token vencido, usado o inexistente', async () => {
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      transaction: jest.fn(async (work) => work(manager)),
    };
    const passwordHasher = { hash: jest.fn().mockResolvedValue('password-hash') };
    const service = new PwdRecoveryService(
      { manager } as any,
      passwordHasher as any,
      defaultConfig as any,
    );
    await expect(
      service.consume('invalid-token', 'NewPassword1!'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });
});
