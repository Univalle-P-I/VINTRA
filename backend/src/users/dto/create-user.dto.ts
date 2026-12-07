import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { documentType } from '../../common/enums/document-type.enum.js';
import { roles } from '../../common/enums/roles.enum.js';
import { userStatus } from '../../common/enums/user-status.enum.js';

/** Account fields accepted by the admin create endpoint; passwords stay server-managed. */
export class CreateUserDto {
  @IsEnum(documentType)
  documentType!: documentType;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El documento es obligatorio.' })
  @MaxLength(20)
  documentId!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'El correo electrónico no tiene un formato válido.' })
  @MaxLength(254)
  email!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El nombre es obligatorio.' })
  @MaxLength(80)
  firstName!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty({ message: 'El apellido es obligatorio.' })
  @MaxLength(80)
  lastName!: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @IsEnum(roles)
  userRole!: roles;

  @IsIn([userStatus.ACTIVE, userStatus.INACTIVE])
  userStatus!: userStatus.ACTIVE | userStatus.INACTIVE;

  @IsOptional()
  @IsBoolean()
  isActive = true;
}
