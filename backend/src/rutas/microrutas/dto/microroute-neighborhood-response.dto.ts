import { ApiProperty } from '@nestjs/swagger';
import { NeighborhoodResponseDto } from '../../barrios/dto/neighborhood-response.dto';

export class MicrorouteNeighborhoodResponseDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid' })
  microrouteId: string;

  @ApiProperty({ type: String, format: 'uuid' })
  neighborhoodId: string;

  @ApiProperty({ type: Number, format: 'int32', minimum: 1 })
  orderVisit: number;

  @ApiProperty({ type: NeighborhoodResponseDto })
  neighborhood: NeighborhoodResponseDto;
}
