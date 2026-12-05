import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { CuadrillasService } from './cuadrillas.service';
import { CreateCrewDto } from './dto/create-crew.dto';
import { ListCrewsQueryDto } from './dto/list-crews-query.dto';
import { UpdateCrewDto } from './dto/update-crew.dto';

/**
 * Endpoints de cuadrillas (VIN-024, #76). Rechaza propiedades desconocidas en
 * el cuerpo y en los filtros, según docs/API_SPECIFICATION.md.
 * El guard JWT y el guard de roles son globales; cada operación declara aquí
 * los permisos correspondientes a docs/openapi.yaml.
 */
@Controller('cuadrillas')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class CuadrillasController {
  constructor(private readonly cuadrillasService: CuadrillasService) {}

  @Post()
  @Roles(roles.ADMIN)
  createCrew(@Body() dto: CreateCrewDto) {
    return this.cuadrillasService.createCrew(dto);
  }

  @Get()
  @Roles(roles.ADMIN, roles.OPERATOR)
  findCrews(@Query() query: ListCrewsQueryDto) {
    return this.cuadrillasService.findCrews(query);
  }

  @Get(':id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  findCrew(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuadrillasService.findCrew(id);
  }

  @Patch(':id')
  @Roles(roles.ADMIN)
  updateCrew(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCrewDto,
  ) {
    return this.cuadrillasService.updateCrew(id, dto);
  }

  @Delete(':id')
  @Roles(roles.ADMIN)
  deactivateCrew(@Param('id', ParseUUIDPipe) id: string) {
    return this.cuadrillasService.deactivateCrew(id);
  }
}
