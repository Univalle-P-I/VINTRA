import { IsOptional, IsUUID } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../../personal/validators/is-iso-date-time-with-zone';

export class ListAsignacionesQueryDto {
  @IsOptional()
  @IsIsoDateTimeWithZone()
  from?: string;

  @IsOptional()
  @IsIsoDateTimeWithZone()
  to?: string;

  @IsOptional()
  @IsUUID()
  crewId?: string;

  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @IsOptional()
  @IsUUID()
  microrouteId?: string;
}
