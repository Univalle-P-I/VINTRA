import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { ListAssignmentsQueryDto } from './dto/list-assignments-query.dto';
import { MyAssignmentsQueryDto } from './dto/my-assignments-query.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { WorkOrderDTO } from './dto/work-order.dto';
import { AsignacionesService } from './asignaciones.service';

@ApiTags('Assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AsignacionesController {
  constructor(private readonly asignacionesService: AsignacionesService) {}

  @Get()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({ description: 'Asignaciones filtradas.' })
  listar(@Query() query: ListAssignmentsQueryDto) {
    return this.asignacionesService.listar(query);
  }

  @Post()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiCreatedResponse({ description: 'Asignación creada.' })
  crear(
    @Body() dto: CreateAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.asignacionesService.crear(dto, actor.id, requestIp);
  }

  @Get('me')
  @Roles(roles.DRIVER)
  @ApiOkResponse({ description: 'Asignaciones del conductor autenticado.' })
  obtenerMias(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: MyAssignmentsQueryDto,
  ) {
    return this.asignacionesService.obtenerMias(actor, query);
  }

  @Get(':assignmentId/work-order')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  @ApiOkResponse({
    type: WorkOrderDTO,
    description: 'Orden de trabajo construida desde la asignación.',
  })
  obtenerOrdenTrabajo(
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.asignacionesService.obtenerOrdenTrabajo(assignmentId, actor);
  }

  @Get(':assignmentId/history')
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({ description: 'Historial de auditoría de la asignación.' })
  obtenerHistorial(@Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    return this.asignacionesService.obtenerHistorial(assignmentId);
  }

  @Get(':assignmentId')
  @Roles(roles.ADMIN, roles.OPERATOR, roles.DRIVER)
  @ApiOkResponse({ description: 'Detalle de una asignación.' })
  obtener(
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.asignacionesService.obtener(assignmentId, actor);
  }

  @Patch(':assignmentId')
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({ description: 'Asignación actualizada.' })
  actualizar(
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @Body() dto: UpdateAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.asignacionesService.actualizar(
      assignmentId,
      dto,
      actor.id,
      requestIp,
    );
  }
}
