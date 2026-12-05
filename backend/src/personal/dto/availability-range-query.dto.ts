import { IsIsoDateTimeWithZone } from '../validators/is-iso-date-time-with-zone';

export class AvailabilityRangeQueryDto {
  @IsIsoDateTimeWithZone()
  from!: string;

  @IsIsoDateTimeWithZone()
  to!: string;
}
