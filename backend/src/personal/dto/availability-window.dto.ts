import { IsBoolean } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../validators/is-iso-date-time-with-zone';

export class AvailabilityWindowDto {
  @IsIsoDateTimeWithZone()
  startAt!: string;

  @IsIsoDateTimeWithZone()
  endAt!: string;

  @IsBoolean()
  isAvailable!: boolean;
}
