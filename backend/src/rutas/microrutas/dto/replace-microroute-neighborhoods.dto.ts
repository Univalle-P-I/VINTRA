import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class NeighborhoodOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  neighborhoodId: string;

  @ApiProperty({ minimum: 1, type: Number })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  orderVisit: number;
}

export class ReplaceMicrorouteNeighborhoodsDto {
  @ApiProperty({ type: [NeighborhoodOrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => NeighborhoodOrderItemDto)
  items: NeighborhoodOrderItemDto[];
}
