import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { userStatus } from '../common/enums/user-status.enum';
import { roles } from '../common/enums/roles.enum';
import { UserAccount } from '../users/entities/user-account.entity';

const future = () => new Date(Date.now() + 60_000);

function build(account: any, passwordOk = true) {
  const userService = {
    findUserAccount: jest.fn().mockResolvedValue(account),
    updateLoginState: jest.fn().mockResolvedValue(undefined),
    registerFailedLogin: jest.fn().mockResolvedValue(undefined),
  };
  const hasher = {
    hash: jest.fn().mockResolvedValue('dummy'),
    verify: jest.fn().mockResolvedValue(passwordOk),
  };
  const sessionRepo = {
    create: jest.fn((x) => x),
    save: jest.fn().mockResolvedValue({ id: 'sid-1' }),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('access.jwt') };
  const config = { get: jest.fn((_k: string, d: unknown) => d) };
  const service = new AuthService(
    userService as any, hasher as any, sessionRepo as any, jwt as any, config as any,
  );
  return { service, userService, hasher, sessionRepo, jwt };
}

const baseAccount = () => ({
  id: 'u1', email: 'a@b.co', firstName: 'Ana', lastName: 'Gil',
  pwdHash: 'hash', isActive: true, userStatus: userStatus.ACTIVE,
  failedAttempts: 0, lockedUntil: null,
  profiles: [{ userRole: roles.OPERATOR }],
});
const dto = { email: 'a@b.co', password: 'x' };

describe('AuthService.authenticate', () => {
  it('devuelve tokens y usuario sin secretos con credenciales válidas', async () => {
    const { service, sessionRepo } = build(baseAccount());
    const res = await service.authenticate(dto, '10.0.0.1');
    expect(res.accessToken).toBe('access.jwt');
    expect(res.user).toEqual({ id: 'u1', firstName: 'Ana', lastName: 'Gil', roles: ['OP'] });
    expect(JSON.stringify(res)).not.toContain('hash');
    const saved = (sessionRepo.create as jest.Mock).mock.calls[0][0];
    expect(saved.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.tokenHash).not.toBe(res.refreshToken);
  });

  it('rechaza un email inexistente con 401 genérico', async () => {
    const { service } = build(null);
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('suma un intento fallido con contraseña incorrecta', async () => {
    const { service, userService } = build(baseAccount(), false);
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(userService.registerFailedLogin).toHaveBeenCalledWith(
      'u1',
      5,
      15,
      expect.any(Date),
    );
  });

  it('bloquea al llegar al umbral', async () => {
    const acc = { ...baseAccount(), failedAttempts: 4 };
    const { service, userService } = build(acc, false);
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(userService.registerFailedLogin).toHaveBeenCalledWith(
      'u1',
      5,
      15,
      expect.any(Date),
    );
  });

  it('rechaza una cuenta bloqueada aunque la contraseña sea correcta', async () => {
    const { service, jwt } = build({ ...baseAccount(), lockedUntil: future() });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('rechaza una cuenta inactiva', async () => {
    const { service } = build({ ...baseAccount(), userStatus: userStatus.INACTIVE });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza una cuenta sin perfiles activos', async () => {
    const { service } = build({ ...baseAccount(), profiles: [] });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('reinicia el conteo tras un login correcto', async () => {
    const { service, userService } = build({ ...baseAccount(), failedAttempts: 3 });
    await service.authenticate(dto);
    expect(userService.updateLoginState).toHaveBeenCalledWith(
      'u1', expect.objectContaining({ failedAttempts: 0, lockedUntil: null }),
    );
  });
});

describe('AuthService.refresh', () => {
  function buildRefresh(rows: Array<{ id: string; user_account_id: string }>) {
    const account = {
      ...baseAccount(),
      profiles: [{ userRole: roles.OPERATOR, isActive: true }],
    };
    const accounts = { findOne: jest.fn().mockResolvedValue(account) };
    const sessions = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: 'sid-2' })),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      query: jest.fn().mockResolvedValue(rows),
      getRepository: jest.fn((entity) =>
        entity === UserAccount ? accounts : sessions,
      ),
    };
    const { service, jwt } = build(baseAccount());
    (service as any).sessionRepo.manager = {
      transaction: jest.fn((work) => work(manager)),
    };
    return { service, manager, sessions, jwt };
  }

  it('rota una sola vez el refresh token y persiste solo el hash nuevo', async () => {
    const { service, manager, sessions, jwt } = buildRefresh([
      { id: 'sid-1', user_account_id: 'u1' },
    ]);
    const result = await service.refresh('refresh-original', '10.0.0.1');

    expect(result).toMatchObject({ accessToken: 'access.jwt' });
    expect(result.refreshToken).not.toBe('refresh-original');
    expect(sessions.update).toHaveBeenCalledWith(
      { id: 'sid-1', isActive: true },
      expect.objectContaining({ isActive: false, revokedAt: expect.any(Date) }),
    );
    const saved = sessions.create.mock.calls[0][0];
    expect(saved.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.tokenHash).not.toBe(result.refreshToken);
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'u1', sid: 'sid-2', roles: ['OP'] }),
    );
    expect(manager.query.mock.calls[0][1][0]).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rechaza un token vencido o ya rotado', async () => {
    const { service } = buildRefresh([]);
    await expect(service.refresh('refresh-old')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
