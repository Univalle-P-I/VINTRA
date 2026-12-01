import { ApiProperty } from '@nestjs/swagger';
import { ApiMultiLineString } from '../../decorators/api-multilinestring.decorator';

export class MicrorouteContractResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'uuid' })
  macrorouteId!: string;

  @ApiProperty({ type: String })
  code!: string;

  @ApiProperty({ type: String })
  name!: string;

  @ApiMultiLineString()
  geom!: unknown;

  @ApiProperty({ type: Boolean })
  isActive!: boolean;
}
