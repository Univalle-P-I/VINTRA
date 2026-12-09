import {
  Body,
  Controller,
  Get,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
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
import { CreateMacrorouteDto } from './dto/create-macroroute.dto';
import { UpdateMacrorouteGeometryDto } from './dto/update-macroroute-geometry.dto';
import { ListMacroroutesQueryDto } from './dto/list-macroroutes-query.dto';
import { MacrorouteContractResponseDto } from './dto/macroroute-contract-response.dto';
import { MacrorouteDetailResponseDto } from './dto/macroroute-detail-response.dto';
import { MacrorutasService } from './macrorutas.service';

@ApiTags('Macrorutas')
@ApiBearerAuth()
@Roles(roles.ADMIN, roles.OPERATOR)
@Controller('macrorutas')
export class MacrorutasController {
  constructor(private readonly macrorutasService: MacrorutasService) {}

  @Post()
  @Roles(roles.ADMIN)
  @ApiCreatedResponse({
    description: 'Macroruta creada.',
    type: MacrorouteContractResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  @ApiConflictResponse({ description: 'El código de la macroruta ya existe.' })
  crear(@Body() dto: CreateMacrorouteDto) {
    return this.macrorutasService.crear(dto);
  }

  @Get()
  @ApiOkResponse({
    description: 'Listado de macrorutas.',
    type: MacrorouteContractResponseDto,
    isArray: true,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  listar(@Query() query: ListMacroroutesQueryDto) {
    return this.macrorutasService.listar(query);
  }

  @Patch(':id')
  @Roles(roles.ADMIN)
  @ApiOkResponse({
    description: 'Geometría de la macroruta actualizada.',
    type: MacrorouteContractResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Solicitud inválida.' })
  @ApiNotFoundResponse({ description: 'Macroruta no encontrada.' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  actualizarGeometria(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateMacrorouteGeometryDto,
  ) {
    return this.macrorutasService.actualizarGeometria(id, dto);
  }

  @Get(':id')
  @ApiOkResponse({
    description: 'Detalle de macroruta.',
    type: MacrorouteDetailResponseDto,
  })
  @ApiBadRequestResponse({ description: 'El identificador no es un UUID válido.' })
  @ApiNotFoundResponse({ description: 'Macroruta no encontrada.' })
  @ApiParam({ name: 'id', type: 'string', format: 'uuid' })
  obtener(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.macrorutasService.obtenerContrato(id);
  }
}
