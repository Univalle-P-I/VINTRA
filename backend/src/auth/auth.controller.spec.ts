import { UnauthorizedException } from '@nestjs/common';
import { AuthController } from './auth.controller';

describe('AuthController', () => {
  const service = {
    authenticate: jest.fn(), getCurrentUser: jest.fn(), refresh: jest.fn(),
    revokeCurrentSession: jest.fn(), forgotPassword: jest.fn(),
    resetPassword: jest.fn(), changePassword: jest.fn(),
  };
  const controller = new AuthController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('delegates login, current-user, and refresh requests', async () => {
    const req = { ip: '127.0.0.1' } as any;
    const dto = { email: 'a@example.test', password: 'secret' } as any;
    await controller.login(dto, req);
    await controller.me({ id: 'u1' } as any);
    await controller.refresh({ refreshToken: 'refresh' } as any, '127.0.0.2');
    expect(service.authenticate).toHaveBeenCalledWith(dto, '127.0.0.1');
    expect(service.getCurrentUser).toHaveBeenCalledWith('u1');
    expect(service.refresh).toHaveBeenCalledWith('refresh', '127.0.0.2');
  });

  it('revokes logout only when the authenticated user has a session id', async () => {
    await controller.logout({ id: 'u1', sid: 'session-1' } as any);
    expect(service.revokeCurrentSession).toHaveBeenCalledWith('session-1');
    await expect(controller.logout({ id: 'u1' } as any)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('delegates password reset request, reset, and authenticated change', async () => {
    const request = { email: 'a@example.test' } as any;
    const reset = { token: 't', newPassword: 'NewPassword1!' } as any;
    const change = { currentPassword: 'OldPassword1!', newPassword: 'NewPassword1!' } as any;
    await controller.requestPasswordReset(request, '127.0.0.1');
    await controller.resetPassword(reset);
    await controller.changePassword(change, { id: 'u1', sid: 's1' } as any);
    expect(service.forgotPassword).toHaveBeenCalledWith('a@example.test', '127.0.0.1');
    expect(service.resetPassword).toHaveBeenCalledWith(reset);
    expect(service.changePassword).toHaveBeenCalledWith('u1', 's1', change);
    await expect(controller.changePassword(change, { id: 'u1' } as any)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
