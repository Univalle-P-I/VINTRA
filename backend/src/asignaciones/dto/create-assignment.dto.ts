import { Equals, IsOptional, IsUUID } from 'class-validator';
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
  @Equals(AssignmentStatus.SCHEDULED, {
    message: 'Una asignación nueva debe iniciar en SCHEDULED.',
  })
  assignmentStatus?: AssignmentStatus;
}
