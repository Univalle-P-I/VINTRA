import { ApiProperty } from '@nestjs/swagger';
import { MicrorouteContractResponseDto } from './microroute-contract-response.dto';
import { MicrorouteNeighborhoodResponseDto } from './microroute-neighborhood-response.dto';

export class MicrorouteDetailResponseDto extends MicrorouteContractResponseDto {
  @ApiProperty({ type: MicrorouteNeighborhoodResponseDto, isArray: true })
  neighborhoods!: MicrorouteNeighborhoodResponseDto[];
}
