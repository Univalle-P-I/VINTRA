import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { UserService } from './users.service';
import { UserAccount } from './entities/user-account.entity';

function build() {
  const account = {
    id: 'user-1',
    isActive: true,
    userStatus: 'ACTIVE',
    pwdHash: 'old-hash',
    failedAttempts: 2,
    lockedUntil: new Date(),
  };
  const queryBuilder = {
    addSelect: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(account),
  };
  const accounts = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    save: jest.fn().mockResolvedValue(account),
  };
  const transaction = {
    getRepository: jest.fn((entity) =>
      entity === UserAccount ? accounts : undefined,
    ),
    query: jest.fn().mockResolvedValue(undefined),
  };
  const manager = {
    transaction: jest.fn((work) => work(transaction)),
    query: jest.fn().mockResolvedValue(undefined),
  };
  const repository = {
    manager,
  };
  const passwordHasher = {
    verify: jest.fn(async (_hash: string, candidate: string) =>
      candidate === 'current-password',
    ),
    hash: jest.fn().mockResolvedValue('new-hash'),
  };
  const service = new UserService(
    repository as any,
    {} as any,
    passwordHasher as any,
    {} as any,
    {} as any,
    {} as any,
  );
  return { service, account, accounts, transaction, manager, passwordHasher };
}

describe('UserService.changePassword', () => {
  it('cambia el hash, limpia bloqueos y revoca las demás sesiones', async () => {
    const { service, account, transaction, passwordHasher } = build();

    await service.changePassword(
      'user-1',
      'current-session',
      'current-password',
      'NewPassword1!',
    );

    expect(account).toMatchObject({
      pwdHash: 'new-hash',
      failedAttempts: 0,
      lockedUntil: null,
    });
    expect(passwordHasher.hash).toHaveBeenCalledWith('NewPassword1!');
    expect(transaction.query).toHaveBeenCalledWith(
      expect.stringContaining('id <> $3'),
      [expect.any(Date), 'user-1', 'current-session'],
    );
  });

  it('rechaza una contraseña actual incorrecta sin cambiar sesiones', async () => {
    const { service, transaction } = build();
    await expect(
      service.changePassword('user-1', 'current-session', 'wrong', 'NewPassword1!'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(transaction.query).not.toHaveBeenCalled();
  });

  it('rechaza reutilizar la contraseña actual', async () => {
    const { service, transaction } = build();
    await expect(
      service.changePassword(
        'user-1',
        'current-session',
        'current-password',
        'current-password',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction.query).not.toHaveBeenCalled();
  });

  it('reinicia intentos fallidos al expirar un bloqueo antes de contar el nuevo fallo', async () => {
    const { service, manager } = build();
    const now = new Date('2026-12-06T12:00:00Z');

    await service.registerFailedLogin('user-1', 5, 15, now);

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('locked_until IS NOT NULL AND locked_until <= $3 THEN 1'),
      ['user-1', 5, now, 15],
    );
  });
});
