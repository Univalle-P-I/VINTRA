import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { userStatus } from '../common/enums/user-status.enum';
import { roles } from '../common/enums/roles.enum';
import { TokenHasherService } from '../common/security/token-hasher.service';

const future = () => new Date(Date.now() + 60_000);

function build(account: any, passwordOk = true) {
  const userService = {
    findUserAccount: jest.fn().mockResolvedValue(account),
    updateLoginState: jest.fn().mockResolvedValue(undefined),
    registerFailedLogin: jest.fn().mockResolvedValue(undefined),
  };
  const hasher = {
    hashPassword: jest.fn().mockResolvedValue('dummy'),
    verifyPassword: jest.fn().mockResolvedValue(passwordOk),
  };
  const tokenHasher = new TokenHasherService();
  const sessionRepo = {
    create: jest.fn((x) => x),
    save: jest.fn().mockResolvedValue({ id: 'sid-1' }),
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('access.jwt') };
  const config = { get: jest.fn((_k: string, d: unknown) => d) };
  const service = new AuthService(
    userService as any,
    hasher as any,
    tokenHasher,
    sessionRepo as any,
    jwt as any,
    config as any,
  );
  return { service, userService, hasher, sessionRepo, jwt };
}

const baseAccount = () => ({
  id: 'u1',
  email: 'a@b.co',
  firstName: 'Ana',
  lastName: 'Gil',
  pwdHash: 'hash',
  isActive: true,
  userStatus: userStatus.ACTIVE,
  failedAttempts: 0,
  lockedUntil: null,
  profiles: [{ userRole: roles.OPERATOR }],
});
const dto = { email: 'a@b.co', password: 'x' };

describe('AuthService.authenticate', () => {
  it('devuelve tokens y usuario sin secretos con credenciales válidas', async () => {
    const { service, sessionRepo } = build(baseAccount());
    const res = await service.authenticate(dto, '10.0.0.1');
    expect(res.accessToken).toBe('access.jwt');
    expect(res.user).toEqual({
      id: 'u1',
      firstName: 'Ana',
      lastName: 'Gil',
      roles: ['OP'],
    });
    expect(JSON.stringify(res)).not.toContain('hash');
    const saved = (sessionRepo.create as jest.Mock).mock.calls[0][0];
    expect(saved.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.tokenHash).not.toBe(res.refreshToken);
  });

  it('rechaza un email inexistente con 401 genérico', async () => {
    const { service } = build(null);
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('suma un intento fallido con contraseña incorrecta', async () => {
    const { service, userService } = build(baseAccount(), false);
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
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
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(userService.registerFailedLogin).toHaveBeenCalledWith(
      'u1',
      5,
      15,
      expect.any(Date),
    );
  });

  it('rechaza una cuenta bloqueada aunque la contraseña sea correcta', async () => {
    const { service, jwt } = build({ ...baseAccount(), lockedUntil: future() });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('rechaza una cuenta inactiva', async () => {
    const { service } = build({
      ...baseAccount(),
      userStatus: userStatus.INACTIVE,
    });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza una cuenta sin perfiles activos', async () => {
    const { service } = build({ ...baseAccount(), profiles: [] });
    await expect(service.authenticate(dto)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('reinicia el conteo tras un login correcto', async () => {
    const { service, userService } = build({
      ...baseAccount(),
      failedAttempts: 3,
    });
    await service.authenticate(dto);
    expect(userService.updateLoginState).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({ failedAttempts: 0, lockedUntil: null }),
    );
  });
});
