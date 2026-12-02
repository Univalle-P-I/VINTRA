import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsUUID, ValidateNested } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../validators/is-iso-date-time-with-zone';

export class DriverAvailabilityWindowDto {
  @IsIsoDateTimeWithZone()
  startAt!: string;

  @IsIsoDateTimeWithZone()
  endAt!: string;

  @IsBoolean()
  isAvailable!: boolean;
}

export class ReplaceDriverAvailabilityDto {
  @IsUUID()
  driverId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DriverAvailabilityWindowDto)
  windows!: DriverAvailabilityWindowDto[];
}

export class DriverAvailabilityQueryDto {
  @IsIsoDateTimeWithZone()
  from!: string;

  @IsIsoDateTimeWithZone()
  to!: string;
}
