import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ApiMultiPolygon } from '../../decorators/api-multipolygon.decorator';

export class NeighborhoodResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  commune?: string | null;

  @ApiProperty({ type: String, maxLength: 120 })
  name: string;

  @ApiMultiPolygon()
  geom: unknown;

  @ApiProperty({ type: Boolean })
  isActive: boolean;
}
