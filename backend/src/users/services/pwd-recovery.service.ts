import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PasswordResetToken } from '../entities/pwd-reset.entity';
import { CredentialHasherService} from '../../common/security/credential-hasher.service';

@Injectable()
export class PwdRecoveryService {
  constructor(
    @InjectRepository(PasswordResetToken)
    private readonly pwdResetTokenRepo: Repository<PasswordResetToken>,
  ) {}

  async consume(token: string, newPassword: string): Promise<void> {
  }

  // Genera el token, lo guarda en la base de datos y retorna el token crudo.
  // Debe incluir el userAccount id para funcionar.
  generateToken(): string {
    throw new Error('Method not implemented.');
  }

  // llama a una clase hasher service general para im
  hashToken(token: string): string {
    throw new Error('Method not implemented.');
  }
}
