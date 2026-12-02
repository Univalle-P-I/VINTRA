import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../../personal/validators/is-iso-date-time-with-zone';
import { AssignmentStatus } from '../entities/assignment.entity';

export class UpdateAssignmentDto {
  @IsOptional()
  @IsEnum(AssignmentStatus)
  assignmentStatus?: AssignmentStatus;

  @IsOptional()
  @IsIsoDateTimeWithZone()
  startedAt?: string | null;

  @IsOptional()
  @IsIsoDateTimeWithZone()
  endedAt?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
