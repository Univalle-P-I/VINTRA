import { IsBoolean, IsEnum, IsOptional, ValidateIf } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../../personal/validators/is-iso-date-time-with-zone';
import { AssignmentStatus } from '../entities/assignment.entity';

export class UpdateAssignmentDto {
  @ValidateIf((_dto, value) => value !== undefined)
  @IsEnum(AssignmentStatus)
  assignmentStatus?: AssignmentStatus;

  @IsOptional()
  @IsIsoDateTimeWithZone()
  startedAt?: string | null;

  @IsOptional()
  @IsIsoDateTimeWithZone()
  endedAt?: string | null;

  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}
