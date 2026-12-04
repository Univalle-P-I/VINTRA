import { Type } from 'class-transformer';
import { IsArray, IsUUID, ValidateNested } from 'class-validator';
import { AvailabilityWindowDto } from './availability-window.dto';

export class ReplaceCrewMemberAvailabilityDto {
  @IsUUID()
  crewMemberId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AvailabilityWindowDto)
  windows!: AvailabilityWindowDto[];
}
