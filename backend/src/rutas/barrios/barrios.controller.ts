import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { roles } from '../../common/enums/roles.enum';
import { ListNeighborhoodsQueryDto } from './dto/list-neighborhoods-query.dto';
import { NeighborhoodResponseDto } from './dto/neighborhood-response.dto';
import { BarriosService } from './barrios.service';

@ApiTags('Barrios')
@ApiBearerAuth()
@Roles(roles.ADMIN, roles.OPERATOR)
@Controller('barrios')
export class BarriosController {
  constructor(private readonly barriosService: BarriosService) {}

  @Get()
  @ApiOkResponse({
    description: 'Listado de barrios.',
    type: NeighborhoodResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  listar(@Query() query: ListNeighborhoodsQueryDto) {
    return this.barriosService.listar(query);
  }

  @Get(':id')
  @ApiOkResponse({
    description: 'Detalle de barrio.',
    type: NeighborhoodResponseDto,
  })
  @ApiBadRequestResponse({ description: 'El identificador no es un UUID válido.' })
  @ApiNotFoundResponse({ description: 'Barrio no encontrado.' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  obtener(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.barriosService.obtener(id);
  }
}
