import { UUID } from "crypto";
import { UserAccount } from "./entities/user-account.entity";
import { UserInfoDto } from "./dto/user-info.dto";
import { CreateUserDto } from "./dto/create-user.dto";
import { ChangePwdDto } from "./dto/change-pwd.dto";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { PasswordHasherService } from "../common/security/password-hasher.service";
import { Profile } from "../profiles/entities/profile.entity";

@Injectable()
export class UserService {
     constructor(
      @InjectRepository(UserAccount)
      private readonly userAccountRepo: Repository<UserAccount>,
      @InjectRepository(Profile)
      private readonly profileRepo: Repository<Profile>,
      private readonly passwordHasher: PasswordHasherService
    ) {}

    async findUserAccount(email: string): Promise<UserAccount | null> {
        return this.userAccountRepo
            .createQueryBuilder('user')
            .addSelect('user.pwdHash')
            .leftJoinAndSelect('user.profiles', 'profile', 'profile.isActive = true')
            .where('LOWER(user.email) = :email', { email: email.toLowerCase() })
            .getOne();
    }

    async updateLoginState(
        id: string,
        state: Partial<Pick<UserAccount, 'failedAttempts' | 'lockedUntil' | 'lastLoginAt'>>,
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
        const expiredLock =
            '"locked_until" IS NOT NULL AND "locked_until" <= :now';
        const nextAttempts =
            `CASE WHEN ${expiredLock} THEN 1 ELSE "failed_attempts" + 1 END`;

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
        throw new Error("Method not implemented.");
    }

    async createNewUser(ForgotDto: CreateUserDto) {
    }

    async changePassword(ChangePwdDto: ChangePwdDto) {
    }

    async disableUser(idUserAccount: UUID){
    }

}
