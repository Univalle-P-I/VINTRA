import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { roles } from '../../common/enums/roles.enum';
import { CreateMicrorouteDto } from './dto/create-microroute.dto';
import { ListMicroroutesQueryDto } from './dto/list-microroutes-query.dto';
import { MicrorouteContractResponseDto } from './dto/microroute-contract-response.dto';
import { MicrorouteDetailResponseDto } from './dto/microroute-detail-response.dto';
import { MicrorouteNeighborhoodResponseDto } from './dto/microroute-neighborhood-response.dto';
import { ReplaceMicrorouteNeighborhoodsDto } from './dto/replace-microroute-neighborhoods.dto';
import { MicrorutasService } from './microrutas.service';

@ApiTags('Microrutas')
@ApiBearerAuth()
@Roles(roles.ADMIN, roles.OPERATOR)
@Controller('microrutas')
export class MicrorutasController {
  constructor(private readonly microrutasService: MicrorutasService) {}

  @Post()
  @Roles(roles.ADMIN)
  @ApiCreatedResponse({
    description: 'Microruta creada.',
    type: MicrorouteContractResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  @ApiConflictResponse({ description: 'El código de la microruta ya existe.' })
  @ApiNotFoundResponse({ description: 'Macroruta no encontrada.' })
  crear(@Body() dto: CreateMicrorouteDto) {
    return this.microrutasService.crear(dto);
  }

  @Get()
  @ApiOkResponse({
    description: 'Listado de microrutas.',
    type: MicrorouteContractResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  listar(@Query() query: ListMicroroutesQueryDto) {
    return this.microrutasService.listar(query);
  }

  @Get(':id')
  @ApiOkResponse({
    description: 'Detalle de microruta y barrios asociados.',
    type: MicrorouteDetailResponseDto,
  })
  @ApiBadRequestResponse({ description: 'El identificador no es un UUID válido.' })
  @ApiNotFoundResponse({ description: 'Microruta no encontrada.' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  obtener(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.microrutasService.obtenerContrato(id);
  }

  @Get(':id/barrios')
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiOkResponse({
    description: 'Asociaciones ordenadas de barrios de una microruta.',
    type: MicrorouteNeighborhoodResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'El identificador no es un UUID válido.' })
  @ApiNotFoundResponse({ description: 'Microruta no encontrada.' })
  listarBarrios(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.microrutasService.listarBarriosAsociados(id);
  }

  @Put(':id/barrios')
  @Roles(roles.ADMIN)
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  @ApiOkResponse({
    description: 'Asociaciones ordenadas de barrios reemplazadas.',
    type: MicrorouteNeighborhoodResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  @ApiNotFoundResponse({ description: 'Microruta o barrio no encontrado.' })
  reemplazarBarrios(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceMicrorouteNeighborhoodsDto,
  ) {
    return this.microrutasService.reemplazarBarrios(id, dto);
  }
}
