import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { LoginDto } from './dto/login.dto';
import { ResetPwdDto } from './dto/reset-pwd.dto';
import { ChangePwdDto } from '../users/dto/change-pwd.dto';
import { UserService } from '../users/users.service';
import { PasswordHasherService } from '../common/security/password-hasher.service';
import { Session } from '../users/entities/session.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { userStatus } from '../common/enums/user-status.enum';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

const INVALID_CREDENTIALS = 'Credenciales inválidas.';

function positiveIntegerConfig(
  config: ConfigService,
  key: string,
  fallback: number,
): number {
  const raw = config.get<string | number>(key, fallback);
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${key} debe ser un entero positivo.`);
  }
  return value;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';
  private readonly maxFailedAttempts: number;
  private readonly lockMinutes: number;
  private readonly refreshTokenTtlDays: number;

  constructor(
    private readonly userService: UserService,
    private readonly passwordHasher: PasswordHasherService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    private readonly jwtService: JwtService,
    config: ConfigService,
  ) {
    // Validar al construir el servicio para impedir que una configuración inválida
    // deje inactivo el bloqueo de cuentas o genere expiraciones incorrectas.
    this.maxFailedAttempts = positiveIntegerConfig(
      config,
      'AUTH_MAX_FAILED_ATTEMPTS',
      5,
    );
    this.lockMinutes = positiveIntegerConfig(config, 'AUTH_LOCK_MINUTES', 15);
    this.refreshTokenTtlDays = positiveIntegerConfig(
      config,
      'AUTH_REFRESH_TOKEN_TTL_DAYS',
      7,
    );
  }

  async onModuleInit() {
    // Hash falso para comparar cuando el email no existe y igualar tiempos.
    this.dummyHash = await this.passwordHasher.hash(randomBytes(16).toString('hex'));
  }

  async authenticate(loginDto: LoginDto, requestIp?: string) {
    const now = new Date();
    const account = await this.userService.findUserAccount(loginDto.email);

    if (!account) {
      await this.passwordHasher.verify(this.dummyHash, loginDto.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const isLocked = account.lockedUntil !== null && account.lockedUntil > now;
    if (isLocked || !account.isActive || account.userStatus !== userStatus.ACTIVE) {
      await this.passwordHasher.verify(this.dummyHash, loginDto.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const valid = await this.passwordHasher.verify(account.pwdHash, loginDto.password);
    if (!valid) {
      await this.userService.registerFailedLogin(
        account.id,
        this.maxFailedAttempts,
        this.lockMinutes,
        now,
      );
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const roles = [...new Set((account.profiles ?? []).map((p) => p.userRole))];
    if (roles.length === 0) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.userService.updateLoginState(account.id, {
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: now,
    });

    const refreshToken = randomBytes(32).toString('base64url');
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userAccountId: account.id,
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        requestIp: requestIp ?? '0.0.0.0',
        expiresAt: new Date(
          now.getTime() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
        ),
      }),
    );

    const payload: JwtPayload = {
      sub: account.id,
      ...(account.email ? { email: account.email } : {}),
      roles,
      sid: session.id,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      refreshToken,
      user: {
        id: account.id,
        firstName: account.firstName,
        lastName: account.lastName,
        roles,
      },
    };
  }

  async getCurrentUser(userId: string) {
    return this.userService.getCurrentUser(userId);
  }

  async refresh(refreshToken: string, requestIp?: string) {
    const tokenHash = createHash('sha256').update(refreshToken).digest('hex');
    const rotated = await this.sessionRepo.manager.transaction(async (manager) => {
      const rows = await manager.query<
        Array<{ id: string; user_account_id: string }>
      >(
        `SELECT id::text AS id, user_account_id::text AS user_account_id
         FROM session
         WHERE token_hash = $1 AND is_active = true AND expires_at > now()
         FOR UPDATE`,
        [tokenHash],
      );
      const currentSession = rows[0];
      if (!currentSession) return null;

      const account = await manager.getRepository(UserAccount).findOne({
        where: { id: currentSession.user_account_id },
        relations: { profiles: true },
      });
      if (
        !account ||
        !account.isActive ||
        account.userStatus !== userStatus.ACTIVE
      ) {
        await manager.getRepository(Session).update(
          { id: currentSession.id },
          { isActive: false, revokedAt: new Date() },
        );
        return null;
      }

      const accountRoles = [...new Set(
        (account.profiles ?? [])
          .filter((profile) => profile.isActive)
          .map((profile) => profile.userRole),
      )];
      if (accountRoles.length === 0) {
        await manager.getRepository(Session).update(
          { id: currentSession.id },
          { isActive: false, revokedAt: new Date() },
        );
        return null;
      }

      const now = new Date();
      await manager.getRepository(Session).update(
        { id: currentSession.id, isActive: true },
        { isActive: false, revokedAt: now, lastUsedAt: now },
      );

      const nextRefreshToken = randomBytes(32).toString('base64url');
      const nextSession = await manager.getRepository(Session).save(
        manager.getRepository(Session).create({
          userAccountId: account.id,
          tokenHash: createHash('sha256')
            .update(nextRefreshToken)
            .digest('hex'),
          requestIp: requestIp ?? '0.0.0.0',
          expiresAt: new Date(
            now.getTime() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
          ),
        }),
      );
      const accessToken = await this.signAccessToken(
        account.id,
        account.email,
        accountRoles,
        nextSession.id,
      );
      return { accessToken, refreshToken: nextRefreshToken };
    });

    if (!rotated) {
      throw new UnauthorizedException('El refresh token no es válido o venció.');
    }
    return rotated;
  }

  async revokeCurrentSession(sessionId: string): Promise<void> {
    const now = new Date();
    await this.sessionRepo.update(
      { id: sessionId, isActive: true },
      { isActive: false, revokedAt: now, lastUsedAt: now },
    );
  }

  async forgotPassword(email: string, requestIp?: string): Promise<void> {
    await this.userService.requestPasswordReset(email, requestIp);
  }

  async resetPassword(resetPwdDto: ResetPwdDto): Promise<void> {
    await this.userService.resetPassword(
      resetPwdDto.token,
      resetPwdDto.newPassword,
    );
  }

  async changePassword(
    userId: string,
    sessionId: string,
    dto: ChangePwdDto,
  ): Promise<void> {
    await this.userService.changePassword(
      userId,
      sessionId,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  private signAccessToken(
    userId: string,
    email: string | null,
    accountRoles: JwtPayload['roles'],
    sessionId: string,
  ): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      ...(email ? { email } : {}),
      roles: accountRoles,
      sid: sessionId,
    } satisfies JwtPayload);
  }
}
