import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { roles } from '../common/enums/roles.enum';
import { userStatus } from '../common/enums/user-status.enum';
import { PasswordHasherService } from '../common/security/password-hasher.service';
import { Profile } from '../profiles/entities/profile.entity';
import { CreateUserProfileDto } from './dto/create-user-profile.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Session } from './entities/session.entity';
import { UserAccount } from './entities/user-account.entity';
import { PwdRecoveryService } from './services/pwd-recovery.service';
import { PasswordResetMailerService } from './services/password-reset-mailer.service';

export interface UserResponse {
  id: string;
  documentType: UserAccount['documentType'];
  documentId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  userStatus: userStatus.ACTIVE | userStatus.INACTIVE;
  isActive: boolean;
  /** Primer perfil activo, por compatibilidad. `roles` trae todos. */
  userRole: roles | null;
  roles: roles[];
}

export interface AuthUserResponse {
  id: string;
  firstName: string;
  lastName: string;
  roles: roles[];
}

export interface ProfileResponse {
  id: string;
  userAccountId: string;
  userRole: roles;
  isActive: boolean;
}

interface UserListRow {
  id: string;
  documentType: UserAccount['documentType'];
  documentId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  userStatus: userStatus.ACTIVE | userStatus.INACTIVE;
  isActive: boolean;
  userRole: roles | null;
  roles: roles[] | null;
}

/** Mensajes de las reglas que protegen el acceso de administración. */
const SELF_DEACTIVATION = 'No puedes desactivar tu propia cuenta.';
const LAST_ADMIN =
  'Es el único administrador activo. Asigna el rol de administrador a otra cuenta activa antes de hacer este cambio.';

@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);
  constructor(
    @InjectRepository(UserAccount)
    private readonly userAccountRepo: Repository<UserAccount>,
    @InjectRepository(Profile)
    private readonly profileRepo: Repository<Profile>,
    private readonly passwordHasher: PasswordHasherService,
    private readonly passwordRecovery: PwdRecoveryService,
    private readonly passwordResetMailer: PasswordResetMailerService,
    private readonly auditContext: ContextoAuditoriaService,
  ) {}

  async findUserAccount(email: string): Promise<UserAccount | null> {
    return this.userAccountRepo
      .createQueryBuilder('user')
      .addSelect('user.pwdHash')
      .leftJoinAndSelect('user.profiles', 'profile', 'profile.isActive = true')
      .where('LOWER(user.email) = :email', { email: email.trim().toLowerCase() })
      .getOne();
  }

  async findAuthenticatedAccount(id: string): Promise<UserAccount | null> {
    return this.userAccountRepo.findOne({
      where: { id },
      relations: { profiles: true },
      order: { profiles: { createdAt: 'ASC' } },
    });
  }

  async findPasswordResetAccount(email: string): Promise<UserAccount | null> {
    return this.userAccountRepo
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email: email.trim().toLowerCase() })
      .andWhere('user.isActive = true')
      .andWhere('user.userStatus = :status', { status: userStatus.ACTIVE })
      .getOne();
  }

  async getCurrentUser(id: string): Promise<AuthUserResponse> {
    const account = await this.findAuthenticatedAccount(id);
    if (
      !account ||
      !account.isActive ||
      account.userStatus !== userStatus.ACTIVE
    ) {
      throw new UnauthorizedException('La cuenta de usuario no está disponible.');
    }

    return {
      id: account.id,
      firstName: account.firstName,
      lastName: account.lastName,
      roles: [...new Set(
        (account.profiles ?? [])
          .filter((profile) => profile.isActive)
          .map((profile) => profile.userRole),
      )],
    };
  }

  async listUsers(query: ListUsersQueryDto = {}): Promise<UserResponse[]> {
    const builder = this.userAccountRepo
      .createQueryBuilder('user')
      .select('user.id', 'id')
      .addSelect('user.documentType', 'documentType')
      .addSelect('user.documentId', 'documentId')
      .addSelect('user.firstName', 'firstName')
      .addSelect('user.lastName', 'lastName')
      .addSelect('user.email', 'email')
      .addSelect('user.phone', 'phone')
      .addSelect('user.userStatus', 'userStatus')
      .addSelect('user.isActive', 'isActive')
      .addSelect(
        `(SELECT profile.user_role
          FROM profile
          WHERE profile.user_account_id = user.id AND profile.is_active = true
          ORDER BY profile.created_at ASC, profile.id ASC
          LIMIT 1)`,
        'userRole',
      )
      .addSelect(
        `ARRAY(SELECT active_profile.user_role::text
          FROM profile AS active_profile
          WHERE active_profile.user_account_id = user.id AND active_profile.is_active = true
          ORDER BY active_profile.created_at ASC, active_profile.id ASC)`,
        'roles',
      )
      .orderBy('user.lastName', 'ASC')
      .addOrderBy('user.firstName', 'ASC')
      .addOrderBy('user.id', 'ASC');

    if (query.q) {
      builder.andWhere(
        `(
          user.firstName ILIKE :q OR user.lastName ILIKE :q
          OR user.documentId ILIKE :q OR COALESCE(user.email, '') ILIKE :q
        )`,
        { q: `%${query.q}%` },
      );
    }
    if (query.userRole) {
      builder.andWhere(
        `EXISTS (
          SELECT 1 FROM profile AS matching_profile
          WHERE matching_profile.user_account_id = user.id
            AND matching_profile.is_active = true
            AND matching_profile.user_role = :userRole
        )`,
        { userRole: query.userRole },
      );
    }
    if (query.isActive !== undefined) {
      builder.andWhere('user.isActive = :isActive', {
        isActive: query.isActive,
      });
    }

    const rows = await builder.getRawMany<UserListRow>();
    return rows.map((row) => this.toUserResponse(row));
  }

  async updateLoginState(
    id: string,
    state: Pick<UserAccount, 'failedAttempts' | 'lockedUntil' | 'lastLoginAt'>,
  ): Promise<void> {
    await this.userAccountRepo.update({ id }, state);
  }

  async registerFailedLogin(
    id: string,
    maxAttempts: number,
    lockMinutes: number,
    now: Date,
  ): Promise<void> {
    // Increment atomically so two simultaneous bad logins cannot lose an attempt.
    await this.userAccountRepo.manager.query(
      `UPDATE user_account
       SET failed_attempts = CASE
             WHEN locked_until IS NOT NULL AND locked_until <= $3 THEN 1
             ELSE failed_attempts + 1
           END,
           locked_until = CASE
             WHEN (CASE
               WHEN locked_until IS NOT NULL AND locked_until <= $3 THEN 1
               ELSE failed_attempts + 1
             END) >= $2
               THEN $3::timestamptz + ($4::int * INTERVAL '1 minute')
             WHEN locked_until IS NOT NULL AND locked_until <= $3 THEN NULL
             ELSE locked_until
           END
       WHERE id = $1 AND is_active = true`,
      [id, maxAttempts, now, lockMinutes],
    );
  }

  async requestPasswordReset(email: string, requestIp?: string): Promise<void> {
    const account = await this.findPasswordResetAccount(email);
    if (!account?.email) return;

    const token = await this.passwordRecovery.createToken(
      account.id,
      requestIp,
      undefined,
      account.email,
    );
    if (!token) return;
    void this.passwordResetMailer
      .sendResetLink({
        email: account.email,
        firstName: account.firstName,
        token,
        purpose: 'recovery',
      })
      .catch(async () => {
        await this.passwordRecovery.revokeToken(token).catch(() => undefined);
        // Never log the email address, token, or SMTP credentials.
        this.logger.warn('No fue posible enviar un enlace de restablecimiento.');
      });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await this.passwordRecovery.consume(token, newPassword);
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.userAccountRepo.manager.transaction(async (transaction) => {
      const accounts = transaction.getRepository(UserAccount);
      const account = await accounts
        .createQueryBuilder('user')
        .addSelect('user.pwdHash')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId })
        .andWhere('user.isActive = true')
        .andWhere('user.userStatus = :status', { status: userStatus.ACTIVE })
        .getOne();

      if (!account) {
        throw new UnauthorizedException('La cuenta no está disponible.');
      }
      if (!(await this.passwordHasher.verify(account.pwdHash, currentPassword))) {
        throw new UnauthorizedException('La contraseña actual no es válida.');
      }
      if (await this.passwordHasher.verify(account.pwdHash, newPassword)) {
        throw new BadRequestException({
          details: [
            {
              field: 'newPassword',
              reason: 'La nueva contraseña debe ser diferente a la actual.',
            },
          ],
        });
      }

      const now = new Date();
      account.pwdHash = await this.passwordHasher.hash(newPassword);
      account.passwordChangedAt = now;
      account.failedAttempts = 0;
      account.lockedUntil = null;
      await accounts.save(account);

      await transaction.query(
        `UPDATE password_reset_token
         SET is_active = false, used_at = $1
         WHERE user_account_id = $2 AND is_active = true AND used_at IS NULL`,
        [now, userId],
      );

      await transaction.query(
        `UPDATE session
         SET is_active = false, revoked_at = $1, last_used_at = $1
         WHERE user_account_id = $2 AND is_active = true AND id <> $3`,
        [now, userId, currentSessionId],
      );
    });
  }

  async getUser(id: string): Promise<UserResponse> {
    const account = await this.userAccountRepo.findOne({
      where: { id },
      relations: { profiles: true },
      order: { profiles: { createdAt: 'ASC' } },
    });
    if (!account) throw new NotFoundException('La cuenta no existe.');
    return this.toUserResponse(account);
  }

  async createNewUser(
    dto: CreateUserDto,
    actorId: string,
    requestIp: string,
  ): Promise<UserResponse> {
    const manager = this.userAccountRepo.manager;
    try {
      return await manager.transaction(async (transaction) => {
        await this.auditContext.setAuditContext(
          transaction,
          actorId,
          requestIp,
        );

        const accountRepository = transaction.getRepository(UserAccount);
        const accounts = await accountRepository
          .createQueryBuilder('user')
          .where('LOWER(user.email) = LOWER(:email)', { email: dto.email })
          .orWhere(
            'user.documentType = :documentType AND user.documentId = :documentId',
            {
              documentType: dto.documentType,
              documentId: dto.documentId,
            },
          )
          .getMany();
        if (accounts.length) {
          const emailExists = accounts.some(
            (account) => account.email?.toLowerCase() === dto.email.toLowerCase(),
          );
          throw new ConflictException({
            details: [
              {
                field: emailExists ? 'email' : 'documentId',
                reason: emailExists
                  ? 'Ya existe una cuenta con ese correo.'
                  : 'Ya existe una cuenta con ese documento.',
              },
            ],
          });
        }

        const temporaryPassword = randomBytes(32).toString('base64url');
        const account = await accountRepository.save(
          accountRepository.create({
            documentType: dto.documentType,
            documentId: dto.documentId,
            pwdHash: await this.passwordHasher.hash(temporaryPassword),
            firstName: dto.firstName,
            lastName: dto.lastName,
            email: dto.email,
            phone: dto.phone ?? null,
            userStatus: dto.userStatus,
            isActive: dto.isActive ?? true,
            failedAttempts: 0,
            lockedUntil: null,
            lastLoginAt: null,
            emailVerifiedAt: null,
            passwordChangedAt: null,
          }),
        );

        const profileRepository = transaction.getRepository(Profile);
        const profile = await profileRepository.save(
          profileRepository.create({
            userAccountId: account.id,
            userAccount: { id: account.id },
            userRole: dto.userRole,
            isActive: true,
          }),
        );
        account.profiles = [profile];

        const resetToken = await this.passwordRecovery.createToken(
          account.id,
          requestIp,
          transaction,
          undefined,
          { skipCooldown: true },
        );
        if (!resetToken) {
          throw new BadRequestException(
            'No fue posible preparar el enlace inicial de acceso.',
          );
        }
        await this.passwordResetMailer.sendResetLink({
          email: dto.email,
          firstName: account.firstName,
          token: resetToken,
          purpose: 'invitation',
        });

        return this.toUserResponse(account);
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }
  }

  async updateUser(
    id: string,
    dto: UpdateUserDto,
    actorId: string,
    requestIp: string,
  ): Promise<UserResponse> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException({
        details: [{ field: 'body', reason: 'Indica al menos un campo para actualizar.' }],
      });
    }

    try {
      await this.userAccountRepo.manager.transaction(async (transaction) => {
        await this.auditContext.setAuditContext(
          transaction,
          actorId,
          requestIp,
        );
        const accounts = transaction.getRepository(UserAccount);
        const account = await accounts.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!account) throw new NotFoundException('La cuenta no existe.');

        const wasEnabled =
          account.isActive && account.userStatus === userStatus.ACTIVE;
        const emailChanged =
          dto.email !== undefined && dto.email !== account.email;
        if (dto.firstName !== undefined) account.firstName = dto.firstName;
        if (dto.lastName !== undefined) account.lastName = dto.lastName;
        if (dto.email !== undefined && emailChanged) {
          account.email = dto.email;
          account.emailVerifiedAt = null;
        }
        if (dto.phone !== undefined) account.phone = dto.phone;
        if (dto.userStatus !== undefined) account.userStatus = dto.userStatus;
        if (dto.isActive !== undefined) account.isActive = dto.isActive;

        const isEnabled =
          account.isActive && account.userStatus === userStatus.ACTIVE;
        const becameInactive = wasEnabled && !isEnabled;
        if (becameInactive) {
          const field = dto.userStatus === userStatus.INACTIVE ? 'userStatus' : 'isActive';
          if (account.id === actorId) {
            throw new ConflictException({ details: [{ field, reason: SELF_DEACTIVATION }] });
          }
          if (await this.isLastActiveAdmin(transaction, account.id)) {
            throw new ConflictException({ details: [{ field, reason: LAST_ADMIN }] });
          }
        }
        await accounts.save(account);

        const becameActive = !wasEnabled && isEnabled;

        if (becameInactive) {
          const now = new Date();
          await transaction.getRepository(Session).update(
            { userAccountId: account.id, isActive: true },
            { isActive: false, revokedAt: now },
          );
        }

        if (emailChanged || becameInactive) {
          await transaction.query(
            `UPDATE password_reset_token
             SET is_active = false, used_at = $1
             WHERE user_account_id = $2 AND is_active = true AND used_at IS NULL`,
            [new Date(), account.id],
          );
        }

        let hasActiveInitialLink = false;
        if (becameActive && !emailChanged && account.passwordChangedAt === null) {
          const [invitation] = await transaction.query<
            Array<{ has_active_link: boolean }>
          >(
            `SELECT EXISTS (
               SELECT 1 FROM password_reset_token
               WHERE user_account_id = $1
                 AND is_active = true
                 AND used_at IS NULL
                 AND expires_at > now()
             ) AS has_active_link`,
            [account.id],
          );
          hasActiveInitialLink = invitation?.has_active_link ?? false;
        }

        if (
          account.passwordChangedAt === null &&
          account.email &&
          (emailChanged || becameActive) &&
          !hasActiveInitialLink
        ) {
          const invitationToken = await this.passwordRecovery.createToken(
            account.id,
            requestIp,
            transaction,
            undefined,
            { skipCooldown: true },
          );
          if (!invitationToken) {
            throw new BadRequestException(
              'No fue posible preparar el enlace inicial de acceso.',
            );
          }
          await this.passwordResetMailer.sendResetLink({
            email: account.email,
            firstName: account.firstName,
            token: invitationToken,
            purpose: 'invitation',
          });
        }
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }

    return this.getUser(id);
  }

  async createUserProfile(
    userId: string,
    dto: CreateUserProfileDto,
    actorId: string,
    requestIp: string,
  ): Promise<ProfileResponse> {
    return this.userAccountRepo.manager.transaction(async (transaction) => {
      await this.auditContext.setAuditContext(transaction, actorId, requestIp);
      const account = await transaction.getRepository(UserAccount).findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('La cuenta no existe.');

      const profiles = transaction.getRepository(Profile);
      const existing = await profiles.findOne({
        where: { userAccountId: userId, userRole: dto.userRole },
      });
      if (existing?.isActive) {
        throw new ConflictException({
          details: [
            {
              field: 'userRole',
              reason: 'La cuenta ya tiene ese perfil activo.',
            },
          ],
        });
      }

      let profile: Profile;
      if (existing) {
        existing.isActive = true;
        profile = await profiles.save(existing);
      } else {
        profile = await profiles.save(
          profiles.create({
            userAccountId: userId,
            userAccount: { id: userId },
            userRole: dto.userRole,
            isActive: true,
          }),
        );
      }

      return {
        id: profile.id,
        userAccountId: profile.userAccountId,
        userRole: profile.userRole,
        isActive: profile.isActive,
      };
    });
  }

  /**
   * Desactiva un perfil de la cuenta. La cuenta conserva al menos un perfil,
   * nadie se quita a sí mismo el rol ADMIN, siempre queda un administrador
   * activo y no se quita DRIVER mientras la cuenta tenga un conductor activo.
   */
  async removeUserProfile(
    userId: string,
    userRole: roles,
    actorId: string,
    requestIp: string,
  ): Promise<ProfileResponse> {
    return this.userAccountRepo.manager.transaction(async (transaction) => {
      await this.auditContext.setAuditContext(transaction, actorId, requestIp);
      const account = await transaction.getRepository(UserAccount).findOne({
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!account) throw new NotFoundException('La cuenta no existe.');

      const profiles = transaction.getRepository(Profile);
      const active = await profiles.find({
        where: { userAccountId: userId, isActive: true },
      });
      const profile = active.find((item) => item.userRole === userRole);
      if (!profile) {
        throw new NotFoundException('La cuenta no tiene ese rol activo.');
      }

      const conflict = (reason: string) =>
        new ConflictException({ details: [{ field: 'userRole', reason }] });
      if (active.length === 1) {
        throw conflict('La cuenta debe conservar al menos un rol.');
      }
      if (userRole === roles.ADMIN) {
        if (userId === actorId) {
          throw conflict('No puedes quitarte el rol de administrador.');
        }
        if (await this.isLastActiveAdmin(transaction, userId)) {
          throw conflict(LAST_ADMIN);
        }
      }
      if (userRole === roles.DRIVER) {
        const [driver] = await transaction.query<Array<{ id: string }>>(
          'SELECT id FROM driver WHERE user_account_id = $1 AND is_active = true LIMIT 1',
          [userId],
        );
        if (driver) {
          throw conflict(
            'La cuenta tiene un conductor activo. Desactívalo en Gestión de personal antes de quitar el rol.',
          );
        }
      }

      profile.isActive = false;
      const saved = await profiles.save(profile);
      return {
        id: saved.id,
        userAccountId: saved.userAccountId,
        userRole: saved.userRole,
        isActive: saved.isActive,
      };
    });
  }

  /**
   * ¿Es la cuenta el único administrador habilitado? Toma un candado de la
   * transacción para que dos cambios simultáneos no dejen el sistema sin
   * administradores.
   */
  private async isLastActiveAdmin(
    transaction: EntityManager,
    accountId: string,
  ): Promise<boolean> {
    await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'vintra:active-admins',
    ]);
    const rows = await transaction.query<
      Array<{ is_admin: boolean; other_admins: number }>
    >(
      `SELECT
         EXISTS (
           SELECT 1
           FROM profile AS admin_profile
           JOIN user_account AS account
             ON account.id = admin_profile.user_account_id
           WHERE admin_profile.user_account_id = $1
             AND admin_profile.user_role = 'ADMIN'
             AND admin_profile.is_active = true
             AND account.is_active = true
             AND account.user_status = 'ACTIVE'
         ) AS is_admin,
         (
           SELECT COUNT(DISTINCT account.id)::int
           FROM user_account AS account
           JOIN profile ON profile.user_account_id = account.id
           WHERE profile.user_role = 'ADMIN'
             AND profile.is_active = true
             AND account.is_active = true
             AND account.user_status = 'ACTIVE'
             AND account.id <> $1
         ) AS other_admins`,
      [accountId],
    );
    const row = rows?.[0];
    return Boolean(row?.is_admin) && Number(row?.other_admins ?? 0) === 0;
  }

  private toUserResponse(
    account: UserAccount | UserListRow,
  ): UserResponse {
    const profiles = 'profiles' in account ? account.profiles ?? [] : [];
    const activeProfile = profiles.find((profile) => profile.isActive);
    const anyProfile = profiles[0];
    const userRole =
      'userRole' in account
        ? account.userRole
        : activeProfile?.userRole ?? anyProfile?.userRole ?? null;
    const activeRoles =
      'roles' in account && Array.isArray(account.roles)
        ? account.roles
        : [...new Set(profiles.filter((profile) => profile.isActive).map((profile) => profile.userRole))];

    return {
      id: account.id,
      documentType: account.documentType,
      documentId: account.documentId,
      firstName: account.firstName,
      lastName: account.lastName,
      email: account.email ?? null,
      phone: account.phone ?? null,
      userStatus: account.userStatus as userStatus.ACTIVE | userStatus.INACTIVE,
      isActive: account.isActive,
      userRole,
      roles: activeRoles,
    };
  }

  private mapDatabaseError(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };
    if (driverError.code !== '23505') return;

    const field = driverError.constraint?.includes('document')
      ? 'documentId'
      : 'email';
    throw new ConflictException({
      details: [
        {
          field,
          reason:
            field === 'email'
              ? 'Ya existe una cuenta con ese correo.'
              : 'Ya existe una cuenta con ese documento.',
        },
      ],
    });
  }
}
