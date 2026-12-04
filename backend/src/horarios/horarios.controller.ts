import { Body, Controller, Get, Ip, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { ListSchedulesQueryDto } from './dto/list-schedules-query.dto';
import { HorariosService } from './horarios.service';

@ApiTags('Schedules')
@ApiBearerAuth()
@Roles(roles.ADMIN, roles.OPERATOR)
@Controller('schedules')
export class HorariosController {
  constructor(private readonly horariosService: HorariosService) {}

  @Get()
  @ApiOkResponse({ description: 'Programaciones de microruta.' })
  listar(@Query() query: ListSchedulesQueryDto) {
    return this.horariosService.listar(query);
  }

  @Post()
  @ApiCreatedResponse({ description: 'Programación creada.' })
  crear(
    @Body() dto: CreateScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.horariosService.crear(dto, actor.id, requestIp);
  }
}
