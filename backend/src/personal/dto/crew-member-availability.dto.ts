import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsUUID, ValidateNested } from 'class-validator';
import { IsIsoDateTimeWithZone } from '../validators/is-iso-date-time-with-zone';

export class CrewMemberAvailabilityWindowDto {
  @IsIsoDateTimeWithZone()
  startAt!: string;

  @IsIsoDateTimeWithZone()
  endAt!: string;

  @IsBoolean()
  isAvailable!: boolean;
}

export class ReplaceCrewMemberAvailabilityDto {
  @IsUUID()
  crewMemberId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CrewMemberAvailabilityWindowDto)
  windows!: CrewMemberAvailabilityWindowDto[];
}

export class CrewMemberAvailabilityQueryDto {
  @IsIsoDateTimeWithZone()
  from!: string;

  @IsIsoDateTimeWithZone()
  to!: string;
}
