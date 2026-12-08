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

describe('UserService read and recovery operations', () => {
  it('returns only active profiles for the current user', async () => {
    const { service } = build();
    jest.spyOn(service, 'findAuthenticatedAccount').mockResolvedValue({
      id: 'user-1', firstName: 'Ana', lastName: 'Paz', isActive: true,
      userStatus: 'ACTIVE' as any,
      profiles: [{ isActive: true, userRole: 'ADMIN' as any }, { isActive: false, userRole: 'DRIVER' as any }],
    } as any);
    await expect(service.getCurrentUser('user-1')).resolves.toEqual({
      id: 'user-1', firstName: 'Ana', lastName: 'Paz', roles: ['ADMIN'],
    });
  });

  it('rejects inactive accounts for the current-user endpoint', async () => {
    const { service } = build();
    jest.spyOn(service, 'findAuthenticatedAccount').mockResolvedValue({
      id: 'user-1', isActive: false, userStatus: 'ACTIVE', profiles: [],
    } as any);
    await expect(service.getCurrentUser('user-1')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('forwards password reset requests and consumes reset tokens', async () => {
    const { service } = build();
    const createToken = jest.fn().mockResolvedValue('one-time-token');
    const sendResetLink = jest.fn().mockResolvedValue(undefined);
    const consume = jest.fn().mockResolvedValue(undefined);
    (service as any).passwordRecovery = { createToken, consume, revokeToken: jest.fn() };
    (service as any).passwordResetMailer = { sendResetLink };
    jest.spyOn(service, 'findPasswordResetAccount').mockResolvedValue({
      id: 'user-1', email: 'ana@example.test', firstName: 'Ana',
    } as any);

    await service.requestPasswordReset('ana@example.test', '127.0.0.1');
    await new Promise((resolve) => setImmediate(resolve));
    expect(createToken).toHaveBeenCalledWith('user-1', '127.0.0.1', undefined, 'ana@example.test');
    expect(sendResetLink).toHaveBeenCalledWith({ email: 'ana@example.test', firstName: 'Ana', token: 'one-time-token', purpose: 'recovery' });
    await service.resetPassword('one-time-token', 'NewPassword1!');
    expect(consume).toHaveBeenCalledWith('one-time-token', 'NewPassword1!');
  });

  it('does not create reset tokens for unknown email addresses', async () => {
    const { service } = build();
    const createToken = jest.fn();
    (service as any).passwordRecovery = { createToken };
    jest.spyOn(service, 'findPasswordResetAccount').mockResolvedValue(null);
    await service.requestPasswordReset('unknown@example.test');
    expect(createToken).not.toHaveBeenCalled();
  });

  it('does not email a reset link when the email changed before token creation', async () => {
    const { service } = build();
    const createToken = jest.fn().mockResolvedValue(null);
    const sendResetLink = jest.fn();
    (service as any).passwordRecovery = { createToken };
    (service as any).passwordResetMailer = { sendResetLink };
    jest.spyOn(service, 'findPasswordResetAccount').mockResolvedValue({
      id: 'user-1', email: 'old@example.test', firstName: 'Ana',
    } as any);

    await service.requestPasswordReset('old@example.test', '127.0.0.1');

    expect(createToken).toHaveBeenCalledWith(
      'user-1',
      '127.0.0.1',
      undefined,
      'old@example.test',
    );
    expect(sendResetLink).not.toHaveBeenCalled();
  });

  it('creates a user, its role profile, and an initial password link', async () => {
    const { service, passwordHasher } = build();
    const accountRepo = {
      createQueryBuilder: jest.fn(() => builder),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'new-user', ...value })),
    };
    const profileRepo = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'new-profile', ...value })),
    };
    const builder = {
      where: jest.fn().mockReturnThis(), orWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const transaction = { getRepository: jest.fn((entity) => entity === UserAccount ? accountRepo : profileRepo) };
    (service as any).userAccountRepo = { manager: { transaction: (work) => work(transaction) } };
    (service as any).passwordRecovery = { createToken: jest.fn().mockResolvedValue('initial-token') };
    (service as any).passwordResetMailer = { sendResetLink: jest.fn().mockResolvedValue(undefined) };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };

    const created = await service.createNewUser({
      documentType: 'CC' as any, documentId: '123456', firstName: 'Ana', lastName: 'Paz',
      email: 'ana@example.test', phone: null, userStatus: 'ACTIVE' as any,
      userRole: 'OP' as any,
    } as any, 'admin-id', '127.0.0.1');

    expect(created).toMatchObject({ id: 'new-user', email: 'ana@example.test', userRole: 'OP' });
    expect(passwordHasher.hash).toHaveBeenCalled();
    expect((service as any).passwordResetMailer.sendResetLink).toHaveBeenCalledWith({ email: 'ana@example.test', firstName: 'Ana', token: 'initial-token', purpose: 'invitation' });
  });

  it('filters and maps user listings', async () => {
    const { service } = build();
    const rows = [{ id: 'u', documentType: 'CC', documentId: '123', firstName: 'Ana', lastName: 'Paz', email: null, phone: null, userStatus: 'ACTIVE', isActive: true, userRole: 'OP' }];
    const builder = { select: jest.fn().mockReturnThis(), addSelect: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(), addOrderBy: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), getRawMany: jest.fn().mockResolvedValue(rows) };
    (service as any).userAccountRepo = { createQueryBuilder: () => builder };
    await expect(service.listUsers({ q: 'Ana', userRole: 'OP' as any, isActive: true })).resolves.toMatchObject([{ id: 'u', userRole: 'OP', email: null }]);
    expect(builder.andWhere).toHaveBeenCalledTimes(3);
  });

  it('updates user fields and revokes sessions when deactivating the account', async () => {
    const { service, account } = build();
    const accountRepo = { findOne: jest.fn().mockResolvedValue(account), save: jest.fn().mockResolvedValue(account) };
    const sessionRepo = { update: jest.fn().mockResolvedValue(undefined) };
    const transaction = {
      getRepository: jest.fn((entity) => entity === UserAccount ? accountRepo : sessionRepo),
      query: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).userAccountRepo = { manager: { transaction: (work) => work(transaction) }, findOne: jest.fn().mockResolvedValue({ ...account, profiles: [] }) };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };
    await service.updateUser('user-1', { email: 'new@example.test', isActive: false } as any, 'admin', '127.0.0.1');
    expect(account.email).toBe('new@example.test');
    expect(account.emailVerifiedAt).toBeNull();
    expect(sessionRepo.update).toHaveBeenCalled();
    expect(accountRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(transaction.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE password_reset_token'),
      [expect.any(Date), 'user-1'],
    );
  });

  it('revokes password reset links when only the account email changes', async () => {
    const { service, account } = build();
    const accountRepo = {
      findOne: jest.fn().mockResolvedValue(account),
      save: jest.fn().mockResolvedValue(account),
    };
    const sessionRepo = { update: jest.fn().mockResolvedValue(undefined) };
    const transaction = {
      getRepository: jest.fn((entity) => entity === UserAccount ? accountRepo : sessionRepo),
      query: jest.fn().mockResolvedValue(undefined),
    };
    (service as any).userAccountRepo = {
      manager: { transaction: (work) => work(transaction) },
      findOne: jest.fn().mockResolvedValue({ ...account, profiles: [] }),
    };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };

    await service.updateUser('user-1', { email: 'new@example.test' } as any, 'admin', '127.0.0.1');

    expect(transaction.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE password_reset_token'),
      [expect.any(Date), 'user-1'],
    );
    expect(sessionRepo.update).not.toHaveBeenCalled();
  });

  it('creates a missing profile and rejects profiles for missing users', async () => {
    const { service, account } = build();
    const profileRepo = { findOne: jest.fn().mockResolvedValue(null), create: jest.fn((value) => value), save: jest.fn(async (value) => ({ id: 'profile-1', ...value })) };
    const accountRepo = { findOne: jest.fn().mockResolvedValue(account) };
    const transaction = { getRepository: jest.fn((entity) => entity === UserAccount ? accountRepo : profileRepo) };
    (service as any).userAccountRepo = { manager: { transaction: (work) => work(transaction) } };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };
    await expect(service.createUserProfile('user-1', { userRole: 'DRIVER' } as any, 'admin', '127.0.0.1')).resolves.toMatchObject({ userAccountId: 'user-1', userRole: 'DRIVER', isActive: true });
    accountRepo.findOne.mockResolvedValue(null);
    await expect(service.createUserProfile('missing', { userRole: 'OP' } as any, 'admin', '127.0.0.1')).rejects.toThrow('La cuenta no existe.');
  });
});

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
    expect(transaction.query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('UPDATE password_reset_token'),
      [expect.any(Date), 'user-1'],
    );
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
