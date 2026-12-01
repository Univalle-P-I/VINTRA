import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../../personal/validators/is-iso-date-time-with-zone';
import { EstadoAsignacion } from '../asignaciones.constants';

export class CrearAsignacionDto {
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
  @IsEnum(EstadoAsignacion)
  assignmentStatus?: EstadoAsignacion;
}
