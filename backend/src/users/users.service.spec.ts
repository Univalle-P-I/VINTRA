import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { UserService } from './users.service';
import { UserAccount } from './entities/user-account.entity';
import { Profile } from '../profiles/entities/profile.entity';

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
    rows[0] = { ...rows[0], roles: ['OP', 'DRIVER'] } as any;
    await expect(service.listUsers({})).resolves.toMatchObject([{ userRole: 'OP', roles: ['OP', 'DRIVER'] }]);
    expect(builder.addSelect).toHaveBeenCalledWith(expect.stringContaining('ARRAY(SELECT active_profile.user_role::text'), 'roles');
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


describe('UserService: acceso de administración y roles', () => {
  function updateFixture(queryResult: unknown = [{ is_admin: false, other_admins: 0 }]) {
    const { service } = build();
    const account = { id: 'user-2', isActive: true, userStatus: 'ACTIVE', email: 'b@example.test', passwordChangedAt: new Date() };
    const accountRepo = { findOne: jest.fn().mockResolvedValue(account), save: jest.fn().mockResolvedValue(account) };
    const sessionRepo = { update: jest.fn().mockResolvedValue(undefined) };
    const transaction = {
      getRepository: jest.fn((entity) => entity === UserAccount ? accountRepo : sessionRepo),
      query: jest.fn(async (sql: string) => (sql.includes('is_admin') ? queryResult : undefined)),
    };
    (service as any).userAccountRepo = {
      manager: { transaction: (work: (manager: unknown) => unknown) => work(transaction) },
      findOne: jest.fn().mockResolvedValue({ ...account, profiles: [{ isActive: true, userRole: 'ADMIN' }] }),
    };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };
    return { service, account, accountRepo, sessionRepo, transaction };
  }

  it('no deja que un administrador desactive su propia cuenta', async () => {
    const { service, accountRepo, sessionRepo } = updateFixture();
    await expect(service.updateUser('user-2', { userStatus: 'INACTIVE' } as any, 'user-2', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ field: 'userStatus', reason: 'No puedes desactivar tu propia cuenta.' }] } });
    expect(accountRepo.save).not.toHaveBeenCalled();
    expect(sessionRepo.update).not.toHaveBeenCalled();
    const other = updateFixture();
    await expect(other.service.updateUser('user-2', { isActive: false } as any, 'user-2', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ field: 'isActive' }] } });
    expect(other.accountRepo.save).not.toHaveBeenCalled();
    expect(other.sessionRepo.update).not.toHaveBeenCalled();
  });

  it('permite editar los datos de la propia cuenta sin desactivarla', async () => {
    const { service, accountRepo } = updateFixture();
    await service.updateUser('user-2', { phone: '3100000000' } as any, 'user-2', '127.0.0.1');
    expect(accountRepo.save).toHaveBeenCalled();
  });

  it('no deja desactivar al último administrador activo', async () => {
    const { service, accountRepo, transaction } = updateFixture([{ is_admin: true, other_admins: 0 }]);
    await expect(service.updateUser('user-2', { userStatus: 'INACTIVE' } as any, 'admin', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ field: 'userStatus', reason: expect.stringContaining('único administrador activo') }] } });
    expect(transaction.query).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtext($1))', ['vintra:active-admins']);
    expect(accountRepo.save).not.toHaveBeenCalled();
  });

  it('desactiva un administrador cuando queda otro activo', async () => {
    const { service, accountRepo, sessionRepo } = updateFixture([{ is_admin: true, other_admins: 1 }]);
    await service.updateUser('user-2', { userStatus: 'INACTIVE' } as any, 'admin', '127.0.0.1');
    expect(accountRepo.save).toHaveBeenCalled();
    expect(sessionRepo.update).toHaveBeenCalled();
  });

  it('devuelve todos los roles activos de la cuenta', async () => {
    const { service } = build();
    (service as any).userAccountRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'u', documentType: 'CC', documentId: '1', firstName: 'Ana', lastName: 'Paz', email: null, phone: null,
        userStatus: 'ACTIVE', isActive: true,
        profiles: [{ isActive: true, userRole: 'OP' }, { isActive: false, userRole: 'ADMIN' }, { isActive: true, userRole: 'DRIVER' }],
      }),
    };
    await expect(service.getUser('u')).resolves.toMatchObject({ userRole: 'OP', roles: ['OP', 'DRIVER'] });
  });

  function removeFixture(
    active: Array<{ userRole: string }>,
    driverRows: unknown[] = [],
    adminRow = [{ is_admin: true, other_admins: 1 }],
    account = { id: 'user-2', isActive: true, userStatus: 'ACTIVE' },
  ) {
    const { service } = build();
    const accountRepo = { findOne: jest.fn().mockResolvedValue(account) };
    const profileRows = active.map((p, i) => ({ id: `p-${i}`, userAccountId: 'user-2', isActive: true, ...p }));
    const profileRepo = { find: jest.fn().mockResolvedValue(profileRows), save: jest.fn(async (value) => value) };
    const transaction = {
      getRepository: jest.fn((entity) => (entity === UserAccount ? accountRepo : entity === Profile ? profileRepo : undefined)),
      query: jest.fn(async (sql: string) => (sql.includes('FROM driver') ? driverRows : sql.includes('is_admin') ? adminRow : undefined)),
    };
    (service as any).userAccountRepo = { manager: { transaction: (work: (manager: unknown) => unknown) => work(transaction) } };
    (service as any).auditContext = { setAuditContext: jest.fn().mockResolvedValue(undefined) };
    return { service, accountRepo, profileRepo, transaction };
  }

  it('quita un rol desactivando el perfil', async () => {
    const { service, profileRepo } = removeFixture([{ userRole: 'OP' }, { userRole: 'ADMIN' }]);
    await expect(service.removeUserProfile('user-2', 'ADMIN' as any, 'admin', '127.0.0.1'))
      .resolves.toEqual({ id: 'p-1', userAccountId: 'user-2', userRole: 'ADMIN', isActive: false });
    expect(profileRepo.save).toHaveBeenCalledWith(expect.objectContaining({ userRole: 'ADMIN', isActive: false }));
  });

  it('rechaza quitar un rol que la cuenta no tiene o que la deja sin roles', async () => {
    let fixture = removeFixture([{ userRole: 'OP' }]);
    await expect(fixture.service.removeUserProfile('user-2', 'DRIVER' as any, 'admin', '127.0.0.1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(fixture.service.removeUserProfile('user-2', 'OP' as any, 'admin', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ field: 'userRole', reason: 'La cuenta debe conservar al menos un rol.' }] } });
    fixture = removeFixture([]);
    fixture.accountRepo.findOne.mockResolvedValue(null);
    await expect(fixture.service.removeUserProfile('missing', 'OP' as any, 'admin', '127.0.0.1')).rejects.toThrow('La cuenta no existe.');
  });

  it('protege el rol de administrador propio y del último administrador', async () => {
    let fixture = removeFixture([{ userRole: 'ADMIN' }, { userRole: 'OP' }]);
    await expect(fixture.service.removeUserProfile('user-2', 'ADMIN' as any, 'user-2', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ reason: 'No puedes quitarte el rol de administrador.' }] } });
    fixture = removeFixture([{ userRole: 'ADMIN' }, { userRole: 'OP' }], [], [{ is_admin: true, other_admins: 0 }]);
    await expect(fixture.service.removeUserProfile('user-2', 'ADMIN' as any, 'admin', '127.0.0.1'))
      .rejects.toBeInstanceOf(ConflictException);
    expect(fixture.profileRepo.save).not.toHaveBeenCalled();
  });

  it('permite quitar ADMIN de una cuenta desactivada sin otros administradores habilitados', async () => {
    const fixture = removeFixture(
      [{ userRole: 'ADMIN' }, { userRole: 'OP' }],
      [],
      [{ is_admin: false, other_admins: 0 }],
      { id: 'user-2', isActive: false, userStatus: 'INACTIVE' },
    );

    await expect(fixture.service.removeUserProfile('user-2', 'ADMIN' as any, 'admin', '127.0.0.1'))
      .resolves.toEqual({ id: 'p-0', userAccountId: 'user-2', userRole: 'ADMIN', isActive: false });
    expect(fixture.profileRepo.save).toHaveBeenCalledWith(expect.objectContaining({ userRole: 'ADMIN', isActive: false }));
    const adminCheckQuery = fixture.transaction.query.mock.calls.find(([query]) => query.includes('AS is_admin'))?.[0] ?? '';
    const targetAdminExists = adminCheckQuery.split('AS is_admin')[0];
    expect(targetAdminExists).toContain('JOIN user_account AS account');
    expect(targetAdminExists).toContain('AND account.is_active = true');
    expect(targetAdminExists).toContain("AND account.user_status = 'ACTIVE'");
  });

  it('no quita el rol de conductor mientras haya un conductor activo', async () => {
    const fixture = removeFixture([{ userRole: 'DRIVER' }, { userRole: 'OP' }], [{ id: 'd-1' }]);
    await expect(fixture.service.removeUserProfile('user-2', 'DRIVER' as any, 'admin', '127.0.0.1'))
      .rejects.toMatchObject({ response: { details: [{ reason: expect.stringContaining('conductor activo') }] } });
    expect(fixture.profileRepo.save).not.toHaveBeenCalled();
  });
});
