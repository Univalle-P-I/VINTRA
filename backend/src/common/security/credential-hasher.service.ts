import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';

@Injectable()
export class CredentialHasherService {
  private readonly passwordOptions = {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  } as const;

  hashPassword(password: string): Promise<string> {
    return argon2.hash(password, this.passwordOptions);
  }

  async verifyPassword(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(passwordHash, password);
    } catch {
      return false;
    }
  }

  needsPasswordRehash(passwordHash: string): boolean {
    return argon2.needsRehash(passwordHash, this.passwordOptions);
  }

  generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
}
