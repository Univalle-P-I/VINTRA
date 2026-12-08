import { UnauthorizedException } from '@nestjs/common';
import { roles } from '../../common/enums/roles.enum';
import { userStatus } from '../../common/enums/user-status.enum';
import { JwtStrategy } from './jwt.strategy';

function build(session: unknown) {
  const queryBuilder = {
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(session),
  };
  const repository = { createQueryBuilder: jest.fn(() => queryBuilder) };
  const strategy = new JwtStrategy(
    { get: jest.fn(() => 'a-secret-with-at-least-32-characters') } as any,
    repository as any,
  );
  return { strategy, queryBuilder };
}

describe('JwtStrategy', () => {
  const payload = { sub: 'user-1', roles: [roles.DRIVER], sid: 'session-1' };

  it('valida la sesión activa y aplica los roles vigentes de la base de datos', async () => {
    const { strategy, queryBuilder } = build({
      id: 'session-1',
      isActive: true,
      userAccount: {
        id: 'user-1',
        email: 'driver@example.test',
        isActive: true,
        userStatus: userStatus.ACTIVE,
        profiles: [
          { userRole: roles.OPERATOR, isActive: true },
          { userRole: roles.DRIVER, isActive: false },
        ],
      },
    });

    await expect(strategy.validate(payload)).resolves.toEqual({
      id: 'user-1',
      email: 'driver@example.test',
      roles: [roles.OPERATOR],
      sid: 'session-1',
    });
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'session.id = :sessionId',
      { sessionId: 'session-1' },
    );
  });

  it('rechaza tokens sin una sesión activa', async () => {
    const { strategy } = build(null);
    await expect(strategy.validate(payload)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
