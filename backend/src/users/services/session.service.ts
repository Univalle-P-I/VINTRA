import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { MoreThan, Repository } from 'typeorm';
import { Session } from '../entities/session.entity';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
  ) {}

  async revokeAllTokens(userAccountId: string): Promise<void> {
    await this.sessionRepo.update(
      { userAccountId, isActive: true },
      { isActive: false, revokedAt: new Date() },
    );
  }

  async createSession(
    userAccountId: string,
    requestIp = '0.0.0.0',
    ttlDays = 7,
  ): Promise<{ session: Session; refreshToken: string }> {
    const refreshToken = randomBytes(32).toString('base64url');
    const now = new Date();
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userAccountId,
        requestIp,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000),
      }),
    );
    return { session, refreshToken };
  }

  async validateToken(refreshToken: string): Promise<boolean> {
    const session = await this.sessionRepo
      .createQueryBuilder('session')
      .addSelect('session.tokenHash')
      .where('session.tokenHash = :tokenHash', {
        tokenHash: this.hashToken(refreshToken),
      })
      .andWhere('session.isActive = true')
      .andWhere('session.expiresAt > :now', { now: new Date() })
      .getOne();
    return session !== null;
  }

  async revokeToken(refreshToken: string): Promise<void> {
    const now = new Date();
    await this.sessionRepo.update(
      {
        tokenHash: this.hashToken(refreshToken),
        isActive: true,
        expiresAt: MoreThan(now),
      },
      { isActive: false, revokedAt: now, lastUsedAt: now },
    );
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
