import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { LoginDto } from './dto/login.dto';
import { ForgotPwdDto } from './dto/forgot-pwd';
import { ResetPwdDto } from './dto/reset-pwd.dto';
import { UserService } from '../users/users.service';
import { PasswordHasherService } from '../common/security/password-hasher.service';
import { Session } from '../users/entities/session.entity';
import { userStatus } from '../common/enums/user-status.enum';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

const INVALID_CREDENTIALS = 'Credenciales inválidas.';

@Injectable()
export class AuthService implements OnModuleInit {
  private dummyHash = '';

  constructor(
    private readonly userService: UserService,
    private readonly passwordHasher: PasswordHasherService,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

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
      await this.registerFailure(account.id, account.failedAttempts, account.lockedUntil, now);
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
    const ttlDays = Number(this.config.get('AUTH_REFRESH_TOKEN_TTL_DAYS', 7));
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userAccountId: account.id,
        tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
        requestIp: requestIp ?? '0.0.0.0',
        expiresAt: new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000),
      }),
    );

    const payload: JwtPayload = {
      sub: account.id,
      email: account.email,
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

  private async registerFailure(
    id: string,
    failedAttempts: number,
    lockedUntil: Date | null,
    now: Date,
  ) {
    const max = Number(this.config.get('AUTH_MAX_FAILED_ATTEMPTS', 5));
    const lockMinutes = Number(this.config.get('AUTH_LOCK_MINUTES', 15));
    // Si un bloqueo ya venció, el conteo empieza de nuevo.
    const base = lockedUntil !== null && lockedUntil <= now ? 0 : failedAttempts;
    const attempts = base + 1;
    await this.userService.updateLoginState(id, {
      failedAttempts: attempts,
      lockedUntil:
        attempts >= max ? new Date(now.getTime() + lockMinutes * 60 * 1000) : null,
    });
  }

  // Revoca el RefreshToken al momento de cerrar sesion
  async revokeCurrentSession(SessionId: string) {}

  // Envia un correo con un email template y token unico para restablecer la contraseña
  async forgotPassword(ForgotDto: ForgotPwdDto) {}

  async resetPassword(resetPwdDto: ResetPwdDto) {}
}