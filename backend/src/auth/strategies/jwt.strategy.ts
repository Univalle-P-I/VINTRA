import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { roles } from '../../common/enums/roles.enum';
import { userStatus } from '../../common/enums/user-status.enum';
import { Session } from '../../users/entities/session.entity';
import type { AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import type { JwtPayload } from '../interfaces/jwt-payload.interface';

const KNOWN_ROLES = new Set<string>(Object.values(roles));

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
  ) {
    const secret = config.get<string>('JWT_SECRET');
    if (!secret || secret.length < 32) {
      throw new Error('JWT_SECRET debe tener al menos 32 caracteres.');
    }

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      algorithms: ['HS256'],
    });
  }


  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!payload || typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new UnauthorizedException('El token no contiene un usuario válido.');
    }

    const tokenRoles = payload.roles ?? [];
    if (
      !Array.isArray(tokenRoles) ||
      tokenRoles.some((role) => !KNOWN_ROLES.has(role))
    ) {
      throw new UnauthorizedException('El token contiene roles no válidos.');
    }

    if (typeof payload.sid !== 'string' || payload.sid.length === 0) {
      throw new UnauthorizedException('El token no contiene una sesión válida.');
    }

    const session = await this.sessionRepo
      .createQueryBuilder('session')
      .innerJoinAndSelect('session.userAccount', 'account')
      .leftJoinAndSelect('account.profiles', 'profile')
      .where('session.id = :sessionId', { sessionId: payload.sid })
      .andWhere('session.userAccountId = :userId', { userId: payload.sub })
      .andWhere('session.isActive = true')
      .andWhere('session.expiresAt > :now', { now: new Date() })
      .getOne();

    const account = session?.userAccount;
    const activeRoles = [...new Set(
      (account?.profiles ?? [])
        .filter((profile) => profile.isActive)
        .map((profile) => profile.userRole),
    )];
    if (
      !account ||
      !account.isActive ||
      account.userStatus !== userStatus.ACTIVE ||
      activeRoles.length === 0
    ) {
      throw new UnauthorizedException('La sesión ya no está activa.');
    }

    return {
      id: payload.sub,
      ...(account.email ? { email: account.email } : {}),
      roles: activeRoles,
      sid: payload.sid,
    };
  }
}
