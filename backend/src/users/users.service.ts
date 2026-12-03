import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { UUID } from 'crypto';
import { Repository } from 'typeorm';
import { userStatus } from '../common/enums/user-status.enum';
import {
  ApiAuthenticationException,
  ApiConflictException,
  ApiNotFoundException,
} from '../common/exceptions/api-http.exceptions';
import { TokenHasherService } from '../common/security/token-hasher.service';
import { Profile } from '../profiles/entities/profile.entity';
import { ChangePwdDto } from './dto/change-pwd.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UserInfoDto } from './dto/user-info.dto';
import { UserAccount } from './entities/user-account.entity';
import { PasswordHasherService } from '../common/security/password-hasher.service';

export interface FindUserAccountOptions {
  includeInactive?: boolean;
}

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userAccountRepo: Repository<UserAccount>,
    @InjectRepository(Profile)
    private readonly profileRepo: Repository<Profile>,
    private readonly tokenHasherService: TokenHasherService,
    private readonly passwordHasherService: PasswordHasherService,
  ) {}

  async findUserAccount(
    email: string,
    options: FindUserAccountOptions = {},
  ): Promise<UserAccount> {
    const query = this.userAccountRepo
      .createQueryBuilder('user')
      .addSelect('user.pwdHash')
      .leftJoinAndSelect('user.profiles', 'profile', 'profile.isActive = true')
      .where('LOWER(user.email) = :email', {
        email: email.trim().toLowerCase(),
      });

    if (!options.includeInactive) {
      query
        .andWhere('user.isActive = :isActive', { isActive: true })
        .andWhere('user.userStatus = :userStatus', {
          userStatus: userStatus.ACTIVE,
        });
    }

    const user = await query.getOne();
    if (!user) throw new ApiNotFoundException();

    return user;
  }

  async updateLoginState(
    id: string,
    state: Partial<
      Pick<UserAccount, 'failedAttempts' | 'lockedUntil' | 'lastLoginAt'>
    >,
  ): Promise<void> {
    await this.userAccountRepo.update(id, state);
  }

  /**
   * Registra un fallo con un único UPDATE. PostgreSQL evalúa el contador
   * actual dentro de la sentencia, por lo que fallos concurrentes no se pisan.
   */
  async registerFailedLogin(
    id: string,
    maxAttempts: number,
    lockMinutes: number,
    now: Date,
  ): Promise<void> {
    const expiredLock = '"locked_until" IS NOT NULL AND "locked_until" <= :now';
    const nextAttempts = `CASE WHEN ${expiredLock} THEN 1 ELSE "failed_attempts" + 1 END`;

    await this.userAccountRepo
      .createQueryBuilder()
      .update(UserAccount)
      .set({
        failedAttempts: () => nextAttempts,
        lockedUntil: () =>
          `CASE WHEN (${nextAttempts}) >= :maxAttempts THEN :lockUntil ELSE NULL END`,
      })
      .where('"id" = :id', { id })
      .setParameters({
        now,
        maxAttempts,
        lockUntil: new Date(now.getTime() + lockMinutes * 60_000),
      })
      .execute();
  }

  async findUserInfo(idUserAccount: UUID): Promise<UserInfoDto> {
    const user = await this.userAccountRepo.findOne({
      where: { id: idUserAccount },
    });

    if (!user) {
      throw new ApiNotFoundException();
    }

    return new UserInfoDto(user);
  }

  async markEmailVerified(email: string, verifiedAt: Date): Promise<void> {
    const user = await this.findUserAccount(email, { includeInactive: true });
    if (!user) throw new ApiNotFoundException();
    if (user.emailVerifiedAt) return;

    user.emailVerifiedAt = verifiedAt;
    user.isActive = true;
    user.userStatus = userStatus.ACTIVE;
    await this.userAccountRepo.save(user);
  }

  async createNewUser(createUserDto: CreateUserDto): Promise<UserInfoDto> {
    const email = createUserDto.email.trim().toLowerCase();
    const documentId = createUserDto.documentId.trim().toUpperCase();
    const existingUser = await this.userAccountRepo.findOne({
      where: [
        { email },
        {
          documentType: createUserDto.documentType,
          documentId,
        },
      ],
    });

    if (existingUser) {
      throw new ApiConflictException();
    }

    // La cuenta aún no puede autenticarse: el usuario establece su clave mediante
    // el flujo de recuperación/verificación una vez esté disponible.
    const initialPasswordHash = await this.passwordHasherService.hashPassword(
      this.tokenHasherService.generateToken(),
    );
    const user = this.userAccountRepo.create({
      ...createUserDto,
      email,
      documentId,
      pwdHash: initialPasswordHash,
      userStatus: userStatus.INACTIVE,
      isActive: false,
    });
    const savedUser = await this.userAccountRepo.save(user);

    return new UserInfoDto(savedUser);
  }

  async changePassword(
    idUserAccount: UUID,
    changePwdDto: ChangePwdDto,
  ): Promise<void> {
    const user = await this.userAccountRepo
      .createQueryBuilder('user')
      .addSelect('user.pwdHash')
      .where('user.id = :id', { id: idUserAccount })
      .getOne();

    if (!user) {
      throw new ApiNotFoundException();
    }

    const currentPasswordIsValid =
      await this.passwordHasherService.verifyPassword(
        user.pwdHash,
        changePwdDto.currentPassword,
      );
    if (!currentPasswordIsValid) {
      throw new ApiAuthenticationException();
    }

    user.pwdHash = await this.passwordHasherService.hashPassword(
      changePwdDto.newPassword,
    );
    user.passwordChangedAt = new Date();
    await this.userAccountRepo.save(user);
  }

  async disableUser(idUserAccount: UUID): Promise<void> {
    const user = await this.userAccountRepo.findOne({
      where: { id: idUserAccount },
    });

    if (!user) {
      throw new ApiNotFoundException();
    }

    if (!user.isActive && user.userStatus === userStatus.INACTIVE) {
      return;
    }

    user.isActive = false;
    user.userStatus = userStatus.INACTIVE;
    await this.userAccountRepo.save(user);
    await this.profileRepo.update(
      { userAccountId: idUserAccount },
      { isActive: false },
    );
  }
}
