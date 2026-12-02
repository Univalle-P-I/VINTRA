import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../../personal/validators/is-iso-date-time-with-zone';
import { AssignmentStatus } from '../entities/assignment.entity';

export class CreateAssignmentDto {
  @IsUUID()
  driverId!: string;

  @IsUUID()
  microrouteScheduleId!: string;

  @IsUUID()
  vehicleId!: string;

  @IsIsoDateTimeWithZone()
  scheduledStartAt!: string;

  @IsIsoDateTimeWithZone()
  scheduledEndAt!: string;

  @IsOptional()
  @IsEnum(AssignmentStatus)
  assignmentStatus?: AssignmentStatus;
}
