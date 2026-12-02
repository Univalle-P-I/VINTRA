import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersController } from './users.controller';
import { UserService } from './users.service';
import { SessionService } from './services/session.service';
import { PwdRecoveryService } from './services/pwd-recovery.service';
import { CredentialHasherService } from '../common/security/credential-hasher.service';
import { UserAccount } from './entities/user-account.entity';
import { Session } from './entities/session.entity';
import { PasswordResetToken } from './entities/pwd-reset.entity';
import { Profile } from '../profiles/entities/profile.entity';
import { EmailValidationToken } from './entities/email-validation-token.entity';
import { EmailValidationService } from './services/email-validation.service';
import { EmailModule } from '../common/email/email.module';

@Module({
  imports: [
    EmailModule,
    TypeOrmModule.forFeature([
  UserAccount,
  Profile,
  Session,
  PasswordResetToken,
  EmailValidationToken,
]),
  ],
  controllers: [UsersController],
  providers: [
    UserService,
    SessionService,
    PwdRecoveryService,
    CredentialHasherService,
    EmailValidationService,
  ],
  exports: [UserService, SessionService, PwdRecoveryService, EmailValidationService],
})
export class UsersModule {}
