import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { EntityManager, Repository } from 'typeorm';
import { PasswordHasherService } from '../../common/security/password-hasher.service';
import { PasswordResetToken } from '../entities/pwd-reset.entity';

type ResetTokenRow = { id: string; user_account_id: string };

function positiveIntegerConfig(
  config: ConfigService,
  key: string,
  fallback: number,
): number {
  const value = Number(config.get<string | number>(key, fallback));
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${key} debe ser un entero positivo.`);
  }
  return value;
}

@Injectable()
export class PwdRecoveryService {
  private readonly tokenTtlMinutes: number;
  private readonly cooldownSeconds: number;

  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly pwdResetTokenRepo: Repository<PasswordResetToken>,
    private readonly passwordHasher: PasswordHasherService,
    config: ConfigService,
  ) {
    this.tokenTtlMinutes = positiveIntegerConfig(
      config,
      'AUTH_PASSWORD_RESET_TOKEN_TTL_MINUTES',
      30,
    );
    this.cooldownSeconds = positiveIntegerConfig(
      config,
      'AUTH_PASSWORD_RESET_COOLDOWN_SECONDS',
      60,
    );
  }

  generateToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async createToken(
    userAccountId: string,
    requestIp: string | undefined,
    providedManager?: EntityManager,
    expectedEmail?: string,
    options: { skipCooldown?: boolean } = {},
  ): Promise<string | null> {
    const create = async (manager: EntityManager): Promise<string | null> => {
      const [account] = await manager.query<Array<{ id: string }>>(
        `SELECT id::text AS id
         FROM user_account
         WHERE id = $1
           AND (
             $2::text IS NULL
             OR (
               is_active = true
               AND user_status = 'ACTIVE'
               AND LOWER(email) = LOWER($2)
             )
           )
         FOR UPDATE`,
        [userAccountId, expectedEmail ?? null],
      );
      if (!account) return null;

      if (!options.skipCooldown) {
        const [rateLimit] = await manager.query<
          Array<{ rate_limited: boolean }>
        >(
          `SELECT EXISTS (
             SELECT 1 FROM password_reset_token
             WHERE user_account_id = $1
               AND created_at > now() - ($2::int * INTERVAL '1 second')
           ) AS rate_limited`,
          [userAccountId, this.cooldownSeconds],
        );
        if (rateLimit?.rate_limited) return null;
      }

      const now = new Date();
      const token = this.generateToken();
      const repository = manager.getRepository(PasswordResetToken);
      await repository.update(
        { userAccountId, isActive: true },
        { isActive: false, usedAt: now },
      );
      await repository.save(
        repository.create({
          userAccountId,
          tokenHash: this.hashToken(token),
          requestIp: requestIp ?? null,
          isActive: true,
          usedAt: null,
          expiresAt: new Date(now.getTime() + this.tokenTtlMinutes * 60_000),
        }),
      );
      return token;
    };

    return providedManager
      ? create(providedManager)
      : this.pwdResetTokenRepo.manager.transaction(create);
  }

  async consume(token: string, newPassword: string): Promise<void> {
    const tokenHash = this.hashToken(token);

    const consumed = await this.pwdResetTokenRepo.manager.transaction(async (manager) => {
      const candidates = await manager.query<ResetTokenRow[]>(
        `SELECT user_account_id::text AS user_account_id
         FROM password_reset_token
         WHERE token_hash = $1 AND is_active = true AND used_at IS NULL
           AND expires_at > now()
         LIMIT 1`,
        [tokenHash],
      );
      const candidate = candidates[0];
      if (!candidate) return false;

      // Always lock the account before its reset-token row. Administrative
      // updates use the same order before revoking links, avoiding a race where
      // an old link is consumed after the account email or status changes.
      // Initial invitation links may be redeemed while an account is inactive;
      // login remains blocked until an administrator activates the account.
      const accounts = await manager.query<Array<{ id: string }>>(
        `SELECT id::text AS id
         FROM user_account
         WHERE id = $1
           AND (
             (is_active = true AND user_status = 'ACTIVE')
             OR password_changed_at IS NULL
           )
         FOR UPDATE`,
        [candidate.user_account_id],
      );
      if (!accounts[0]) return false;

      const rows = await manager.query<ResetTokenRow[]>(
        `SELECT id::text AS id, user_account_id::text AS user_account_id
         FROM password_reset_token
         WHERE token_hash = $1 AND user_account_id = $2
           AND is_active = true AND used_at IS NULL AND expires_at > now()
         FOR UPDATE`,
        [tokenHash, candidate.user_account_id],
      );
      const resetToken = rows[0];
      if (!resetToken) return false;

      const passwordHash = await this.passwordHasher.hash(newPassword);
      const now = new Date();
      await manager.query(
        `UPDATE password_reset_token
         SET is_active = false, used_at = $1
         WHERE id = $2`,
        [now, resetToken.id],
      );
      await manager.query(
        `UPDATE user_account
         SET pwd_hash = $1, password_changed_at = $2,
             failed_attempts = 0, locked_until = NULL
         WHERE id = $3`,
        [passwordHash, now, resetToken.user_account_id],
      );
      await manager.query(
        `UPDATE session
         SET is_active = false, revoked_at = $1
         WHERE user_account_id = $2 AND is_active = true`,
        [now, resetToken.user_account_id],
      );

      return true;
    });

    if (!consumed) {
      throw new UnauthorizedException('El enlace de restablecimiento no es válido o venció.');
    }
  }

  async revokeToken(token: string): Promise<void> {
    await this.pwdResetTokenRepo.update(
      { tokenHash: this.hashToken(token), isActive: true },
      { isActive: false, usedAt: new Date() },
    );
  }
}
