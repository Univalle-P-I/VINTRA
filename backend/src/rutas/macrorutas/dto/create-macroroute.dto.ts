import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ApiMultiLineString } from '../../decorators/api-multilinestring.decorator';
import { IsMultiLineString } from '../../validators/is-multilinestring';

export class CreateMacrorouteDto {
  @ApiProperty({ minLength: 1, maxLength: 30 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code!: string;

  @ApiProperty({ minLength: 1, maxLength: 120 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiMultiLineString()
  @IsMultiLineString()
  geom!: unknown;
}
