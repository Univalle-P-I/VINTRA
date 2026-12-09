import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { MapDataQueryDto } from './dto/map-data-query.dto';
import { MapDataService } from './map-data.service';

@ApiTags('Routes')
@ApiBearerAuth()
@Controller()
export class MapDataController {
  constructor(private readonly mapDataService: MapDataService) {}

  @Get('map-data')
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({ description: 'Geometría operativa y posiciones recientes.' })
  getMapData(@Query() query: MapDataQueryDto) {
    return this.mapDataService.getMapData(query);
  }
}
