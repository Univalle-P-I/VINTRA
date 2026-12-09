import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ChangePwdDto } from './change-pwd.dto';
import { CreateProfileDto as AssignProfileDto } from './create-profile.dto';
import { CreateUserDto } from './create-user.dto';
import { EditUserInfoDto } from './edit-user-info.dto';
import { selfEditInfo } from './self-edit-info.dto';
import { UserInfoDto } from './user-info.dto';
import { documentType } from '../../common/enums/document-type.enum';
import { roles } from '../../common/enums/roles.enum';
import { userStatus } from '../../common/enums/user-status.enum';
import { UpdateUserDto } from './update-user.dto';
import { ListUsersQueryDto } from './list-users-query.dto';
import { PasswordResetRequestDto } from '../../auth/dto/password-reset-request.dto';
import type { UserAccount } from '../entities/user-account.entity';

describe('DTOs de usuario', () => {
  it('valida las contraseñas actual y nueva con los requisitos de seguridad', () => {
    const dto = plainToInstance(ChangePwdDto, {
      currentPassword: 'Current1!',
      newPassword: 'NewPass1!',
    });
    expect(validateSync(dto)).toHaveLength(0);
    expect(validateSync(plainToInstance(ChangePwdDto, { currentPassword: '', newPassword: 'weak' })).length).toBeGreaterThan(0);
  });

  it('valida el UUID y el rol al asignar un perfil', () => {
    const valid = plainToInstance(AssignProfileDto, {
      userAccountId: 'a1b2c3d4-e5f6-47a8-9123-123456789abc',
      userRole: roles.ADMIN,
    });
    expect(validateSync(valid)).toHaveLength(0);
    expect(validateSync(plainToInstance(AssignProfileDto, { userAccountId: 'bad', userRole: 'NOPE' })).length).toBeGreaterThan(0);
  });

  it('normaliza y valida los campos de registro del usuario', () => {
    const dto = plainToInstance(CreateUserDto, {
      documentType: documentType.CEDULA,
      documentId: '  ab-123  ',
      email: '  USER@EXAMPLE.COM ',
      firstName: ' Ada ',
      lastName: ' Lovelace ',
      phone: '123456',
      userRole: roles.OPERATOR,
      userStatus: userStatus.ACTIVE,
    });
    expect(dto.documentId).toBe('AB-123');
    expect(dto.email).toBe('user@example.com');
    expect(dto.firstName).toBe('Ada');
    expect(dto.lastName).toBe('Lovelace');
    expect(validateSync(dto)).toHaveLength(0);
    expect(
      validateSync(
        plainToInstance(CreateUserDto, {
          documentType: dto.documentType,
          documentId: dto.documentId,
          email: 'invalid',
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          userRole: dto.userRole,
          userStatus: dto.userStatus,
        }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      validateSync(
        plainToInstance(CreateUserDto, {
          documentType: dto.documentType,
          documentId: dto.documentId,
          email: dto.email,
          firstName: dto.firstName,
          lastName: dto.lastName,
          phone: dto.phone,
          userRole: 'UNKNOWN',
          userStatus: dto.userStatus,
        }),
      ).length,
    ).toBeGreaterThan(0);
  });

  it('acepta cambios parciales y transforma los campos proporcionados', () => {
    const dto = plainToInstance(EditUserInfoDto, {
      firstName: ' Ada ',
      lastName: ' Lovelace ',
      email: ' ADA@EXAMPLE.COM ',
    });
    expect(dto).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' });
    expect(validateSync(dto)).toHaveLength(0);
    expect(validateSync(plainToInstance(EditUserInfoDto, { firstName: '   ' })).length).toBeGreaterThan(0);
  });

  it('valida la edición propia y el formato del correo', () => {
    expect(validateSync(plainToInstance(selfEditInfo, { email: 'a@example.com' }))).toHaveLength(0);
    expect(validateSync(plainToInstance(selfEditInfo, { email: 'bad' })).length).toBeGreaterThan(0);
  });

  it('copia los campos expuestos del usuario al DTO de respuesta', () => {
    const source = {
      id: 'user-1', documentType: documentType.CEDULA, documentId: '123',
      firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '555',
      userStatus: userStatus.ACTIVE, emailVerifiedAt: null,
      createdAt: new Date('2025-01-01T00:00:00Z'), updatedAt: new Date('2025-01-02T00:00:00Z'),
      pwdHash: 'secret',
    } as unknown as UserAccount;
    const dto = new UserInfoDto(source);
    expect(dto.email).toBe('ada@example.com');
    expect(dto.userStatus).toBe(userStatus.ACTIVE);
    expect(dto).not.toHaveProperty('pwdHash');
  });

  it('valida y normaliza cambios administrativos parciales', () => {
    const dto = plainToInstance(UpdateUserDto, {
      firstName: ' Ana ', lastName: 'Paz ', email: ' ANA@EXAMPLE.COM ',
      phone: ' 123 ', userStatus: userStatus.INACTIVE, isActive: false,
    });
    expect(dto).toMatchObject({ firstName: 'Ana', lastName: 'Paz', email: 'ana@example.com', phone: '123', isActive: false });
    expect(validateSync(dto)).toHaveLength(0);
    expect(validateSync(plainToInstance(UpdateUserDto, { firstName: '  ', userStatus: 'BAD', isActive: 'false' })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(UpdateUserDto, { email: null, phone: null })).length).toBe(0);
    expect(validateSync(plainToInstance(UpdateUserDto, { email: 'bad' })).length).toBeGreaterThan(0);
  });

  it('normaliza y valida filtros del listado de usuarios', () => {
    const dto = plainToInstance(ListUsersQueryDto, { q: ' Ana ', userRole: roles.OPERATOR, isActive: 'false' });
    expect(dto).toMatchObject({ q: 'Ana', userRole: roles.OPERATOR, isActive: false });
    expect(validateSync(dto)).toHaveLength(0);
    expect(validateSync(plainToInstance(ListUsersQueryDto, { userRole: 'BAD', isActive: 'yes' })).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(ListUsersQueryDto, { q: 12 })).length).toBeGreaterThan(0);
  });

  it('normaliza correo en solicitud de restablecimiento y rechaza formatos inválidos', () => {
    const dto = plainToInstance(PasswordResetRequestDto, { email: ' ANA@EXAMPLE.COM ' });
    expect(dto.email).toBe('ana@example.com');
    expect(validateSync(dto)).toHaveLength(0);
    expect(validateSync(plainToInstance(PasswordResetRequestDto, { email: null })).length).toBeGreaterThan(0);
  });
});
