import { IsEnum } from 'class-validator';
import { roles } from '../../common/enums/roles.enum.js';

export class CreateUserProfileDto {
  @IsEnum(roles, { message: 'El rol indicado no es válido.' })
  userRole!: roles;
}
