import { IsNotEmpty } from 'class-validator';
import { ApiMultiLineString } from '../../decorators/api-multilinestring.decorator';
import { IsMultiLineString } from '../../validators/is-multilinestring';

export class UpdateMacrorouteGeometryDto {
  @IsNotEmpty()
  @ApiMultiLineString()
  @IsMultiLineString()
  geom!: unknown;
}
