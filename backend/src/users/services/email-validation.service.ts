import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { EntityManager, Repository } from 'typeorm';
import { EmailValidationToken } from '../entities/email-validation-token.entity';

type EmailTokenRow = {
  id: string;
  user_account_id: string;
  email: string;
};

@Injectable()
export class EmailValidationService {
  constructor(
    @InjectRepository(EmailValidationToken)
    private readonly emailValidationTokenRepo: Repository<EmailValidationToken>,
  ) {}

  async validateEmailToken(token: string): Promise<boolean> {
    const tokenHash = this.hashEmailToken(token);
    return this.emailValidationTokenRepo.manager.transaction(async (manager) => {
      const rows = await manager.query<EmailTokenRow[]>(
        `SELECT id::text AS id, user_account_id::text AS user_account_id, email
         FROM email_verification_token
         WHERE token_hash = $1 AND is_active = true AND used_at IS NULL
           AND expires_at > now()
         FOR UPDATE`,
        [tokenHash],
      );
      const emailToken = rows[0];
      if (!emailToken) return false;

      const now = new Date();
      await manager.query(
        `UPDATE email_verification_token
         SET is_active = false, used_at = $1 WHERE id = $2`,
        [now, emailToken.id],
      );
      await manager.query(
        `UPDATE user_account
         SET email = $1, email_verified_at = $2 WHERE id = $3`,
        [emailToken.email, now, emailToken.user_account_id],
      );
      return true;
    });
  }

  generateEmailToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashEmailToken(emailToken: string): string {
    return createHash('sha256').update(emailToken).digest('hex');
  }

  async saveHashEmailToken(
    userAccountId: string,
    email: string,
    requestIp?: string,
  ): Promise<string> {
    const create = async (manager: EntityManager): Promise<string> => {
      const [account] = await manager.query<Array<{ id: string }>>(
        'SELECT id::text AS id FROM user_account WHERE id = $1 FOR UPDATE',
        [userAccountId],
      );
      if (!account) throw new NotFoundException('La cuenta no existe.');

      const now = new Date();
      const token = this.generateEmailToken();
      const repository = manager.getRepository(EmailValidationToken);
      await repository.update(
        { userAccountId, isActive: true },
        { isActive: false, usedAt: now },
      );
      await repository.save(
        repository.create({
          userAccountId,
          email: email.trim().toLowerCase(),
          tokenHash: this.hashEmailToken(token),
          requestIp: requestIp ?? null,
          isActive: true,
          usedAt: null,
          expiresAt: new Date(now.getTime() + 30 * 60_000),
        }),
      );
      return token;
    };

    return this.emailValidationTokenRepo.manager.transaction(create);
  }
}
