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
import { CredentialHasherService } from '../common/security/credential-hasher.service';
import { Profile } from '../profiles/entities/profile.entity';
import { ChangePwdDto } from './dto/change-pwd.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UserInfoDto } from './dto/user-info.dto';
import { UserAccount } from './entities/user-account.entity';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userAccountRepo: Repository<UserAccount>,
    @InjectRepository(Profile)
    private readonly profileRepo: Repository<Profile>,
    private readonly credentialHasher: CredentialHasherService,
  ) {}

  async findUserAccount(email: string): Promise<UserAccount> {
    const user = await this.userAccountRepo.findOne({
      where: { email: email.trim().toLowerCase() },
    });

    if (!user) {
      throw new ApiNotFoundException();
    }

    return user;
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
    const user = await this.findUserAccount(email);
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
    const initialPasswordHash = await this.credentialHasher.hashPassword(
      this.credentialHasher.generateToken(),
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

    const currentPasswordIsValid = await this.credentialHasher.verifyPassword(
      user.pwdHash,
      changePwdDto.currentPassword,
    );
    if (!currentPasswordIsValid) {
      throw new ApiAuthenticationException();
    }

    user.pwdHash = await this.credentialHasher.hashPassword(changePwdDto.newPassword);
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
    await this.profileRepo.update({ userAccountId: idUserAccount }, { isActive: false });
  }
}
