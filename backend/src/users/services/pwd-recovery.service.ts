import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ApiAuthenticationException } from '../../common/exceptions/api-http.exceptions';
import { PasswordHasherService } from '../../common/security/password-hasher.service';
import { TokenHasherService } from '../../common/security/token-hasher.service';
import { UserAccount } from '../entities/user-account.entity';
import { PasswordResetToken } from '../entities/pwd-reset.entity';

const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class PwdRecoveryService {
  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly pwdResetTokenRepo: Repository<PasswordResetToken>,
    @InjectRepository(UserAccount)
    private readonly userAccountRepo: Repository<UserAccount>,
    private readonly passwordHasher: PasswordHasherService,
    private readonly tokenHasher: TokenHasherService,
  ) {}

  async consume(token: string, newPassword: string): Promise<void> {
    const tokenRecord = await this.pwdResetTokenRepo.findOne({
      where: {
        tokenHash: this.tokenHasher.hashToken(token),
        isActive: true,
        usedAt: IsNull(),
      },
    });

    if (!tokenRecord || tokenRecord.expiresAt.getTime() <= Date.now()) {
      if (tokenRecord) {
        tokenRecord.isActive = false;
        await this.pwdResetTokenRepo.save(tokenRecord);
      }
      throw new ApiAuthenticationException();
    }

    const now = new Date();
    const pwdHash = await this.passwordHasher.hashPassword(newPassword);
    tokenRecord.isActive = false;
    tokenRecord.usedAt = now;
    await this.pwdResetTokenRepo.save(tokenRecord);
    await this.userAccountRepo.update(tokenRecord.userAccountId, {
      pwdHash,
      passwordChangedAt: now,
    });
  }

  async generateToken(
    userAccountId: string,
    requestIp?: string,
  ): Promise<string> {
    await this.pwdResetTokenRepo.update(
      { userAccountId, isActive: true },
      { isActive: false },
    );

    const token = this.tokenHasher.generateToken();
    const tokenRecord = this.pwdResetTokenRepo.create({
      userAccountId,
      tokenHash: this.tokenHasher.hashToken(token),
      requestIp: requestIp ?? null,
      isActive: true,
      usedAt: null,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
    });
    await this.pwdResetTokenRepo.save(tokenRecord);

    return token;
  }

  hashToken(token: string): string {
    return this.tokenHasher.hashToken(token);
  }
}
