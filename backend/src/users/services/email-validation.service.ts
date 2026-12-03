import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiNotFoundException } from '../../common/exceptions/api-http.exceptions';
import { TokenHasherService } from '../../common/security/token-hasher.service';
import { UserService } from '../users.service';
import { EmailValidationToken } from '../entities/email-validation-token.entity';

const EMAIL_TOKEN_TTL_MS = 168 * 60 * 60 * 1000;

@Injectable()
export class EmailValidationService {
  constructor(
    @InjectRepository(EmailValidationToken)
    private readonly emailValidationTokenRepo: Repository<EmailValidationToken>,
    private readonly userService: UserService,
    private readonly tokenHasherService: TokenHasherService,
  ) {}

  generateEmailToken(): Promise<string> {
    return Promise.resolve(this.tokenHasherService.generateToken());
  }

  /** Creates a single-use validation token and returns its raw value for delivery. */
  async saveHashEmailToken(
    email: string,
    requestIp?: string,
  ): Promise<string | null> {
    const user = await this.userService.findUserAccount(email, {
      includeInactive: true,
    });
    if (!user) throw new ApiNotFoundException();
    if (user.emailVerifiedAt) {
      return null;
    }

    await this.emailValidationTokenRepo.update(
      { userAccountId: user.id, isActive: true },
      { isActive: false },
    );

    const token = await this.generateEmailToken();
    const expiresAt = new Date(Date.now() + EMAIL_TOKEN_TTL_MS);
    const tokenRecord = this.emailValidationTokenRepo.create({
      userAccountId: user.id,
      userAccount: user,
      tokenHash: this.tokenHasherService.hashToken(token),
      requestIp: requestIp ?? null,
      isActive: true,
      usedAt: null,
      expiresAt,
    });

    await this.emailValidationTokenRepo.save(tokenRecord);
    return token;
  }

  /** Validates and consumes a token, activating the account's verified email. */
  async validateEmailToken(email: string, token: string): Promise<boolean> {
    const user = await this.userService.findUserAccount(email, {
      includeInactive: true,
    });
    if (!user) return false;
    const tokenHash = this.tokenHasherService.hashToken(token);
    const tokenRecord = await this.emailValidationTokenRepo.findOne({
      where: {
        userAccountId: user.id,
        tokenHash,
        isActive: true,
      },
    });

    if (!tokenRecord || tokenRecord.expiresAt.getTime() <= Date.now()) {
      if (tokenRecord) {
        tokenRecord.isActive = false;
        await this.emailValidationTokenRepo.save(tokenRecord);
      }
      return false;
    }

    tokenRecord.isActive = false;
    tokenRecord.usedAt = new Date();
    await this.emailValidationTokenRepo.save(tokenRecord);

    await this.userService.markEmailVerified(email, tokenRecord.usedAt);

    return true;
  }

  async hashEmailToken(emailToken: string): Promise<string> {
    return this.tokenHasherService.hashToken(emailToken);
  }
}
