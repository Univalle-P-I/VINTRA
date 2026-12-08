import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

const WITH_TIME_ZONE = /(Z|[+-]\d{2}:\d{2})$/i;

export class MapDataQueryDto {
  @IsOptional()
  @IsUUID('4')
  assignmentId?: string;

  @IsOptional()
  @IsDateString()
  @Matches(WITH_TIME_ZONE, {
    message: 'from debe incluir una zona horaria.',
  })
  from?: string;

  @IsOptional()
  @IsDateString()
  @Matches(WITH_TIME_ZONE, {
    message: 'to debe incluir una zona horaria.',
  })
  to?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  @Min(1)
  @Max(1000)
  limit = 500;
}
