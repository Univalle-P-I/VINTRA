import {
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { LoginDto } from './dto/login.dto';
import { ForgotPwdDto } from './dto/forgot-pwd';
import { ResetPwdDto } from './dto/reset-pwd.dto';
import { UserService } from '../users/users.service';
import { PasswordHasherService } from '../common/security/password-hasher.service';
import { TokenHasherService } from '../common/security/token-hasher.service';
import { Session } from '../users/entities/session.entity';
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
    private readonly tokenHasherService: TokenHasherService,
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
    this.dummyHash = await this.passwordHasher.hashPassword(
      randomBytes(16).toString('hex'),
    );
  }

  async authenticate(loginDto: LoginDto, requestIp?: string) {
    const now = new Date();
    const account = await this.userService.findUserAccount(loginDto.email, {
      includeInactive: true,
    });

    if (!account) {
      await this.passwordHasher.verifyPassword(
        this.dummyHash,
        loginDto.password,
      );
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const isLocked = account.lockedUntil !== null && account.lockedUntil > now;
    if (
      isLocked ||
      !account.isActive ||
      account.userStatus !== userStatus.ACTIVE
    ) {
      await this.passwordHasher.verifyPassword(
        this.dummyHash,
        loginDto.password,
      );
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const valid = await this.passwordHasher.verifyPassword(
      account.pwdHash,
      loginDto.password,
    );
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

    const refreshToken = this.tokenHasherService.generateToken();
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userAccountId: account.id,
        tokenHash: this.tokenHasherService.hashToken(refreshToken),
        requestIp: requestIp ?? '0.0.0.0',
        expiresAt: new Date(
          now.getTime() + this.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
        ),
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

  // Revoca el RefreshToken al momento de cerrar sesion
  async revokeCurrentSession(SessionId: string) {}

  // Envia un correo con un email template y token unico para restablecer la contraseña
  async forgotPassword(ForgotDto: ForgotPwdDto) {}

  async resetPassword(resetPwdDto: ResetPwdDto) {}
}
