import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { AsignacionesService } from './asignaciones.service';
import { CrearAsignacionDto } from './dto/crear-asignacion.dto';
import { ListAsignacionesQueryDto } from './dto/list-asignaciones-query.dto';

/**
 * Asignación de conductor + vehículo a una programación de microruta (#93).
 *
 * Respuestas: 201 creada; 400 solicitud inválida o fecha que no corresponde al
 * día de la programación; 404 recurso inexistente; 409 recurso inhabilitado,
 * no disponible u ocupado (`details` indica el motivo por campo).
 */
@Controller('assignments')
@Roles(roles.ADMIN, roles.OPERATOR)
export class AsignacionesController {
  constructor(private readonly asignacionesService: AsignacionesService) {}

  @Post()
  crear(@Body() dto: CrearAsignacionDto) {
    return this.asignacionesService.crear(dto);
  }

  @Get()
  listar(@Query() query: ListAsignacionesQueryDto) {
    return this.asignacionesService.listar(query);
  }

  @Get(':id')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  obtener(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.asignacionesService.obtener(id, user);
  }
}
