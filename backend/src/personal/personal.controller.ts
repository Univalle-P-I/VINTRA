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
import { CreateCrewMemberDto } from './dto/create-crew-member.dto';
import { CreateDriverDto } from './dto/create-driver.dto';
import { ListCrewMembersQueryDto } from './dto/list-crew-members-query.dto';
import { ListDriversQueryDto } from './dto/list-drivers-query.dto';
import { UpdateCrewMemberDto } from './dto/update-crew-member.dto';
import { UpdateDriverDto } from './dto/update-driver.dto';
import { PersonalService } from './personal.service';

/**
 * Endpoints de personal (VIN-024, #76). Rechaza propiedades desconocidas en el
 * cuerpo y en los filtros, según docs/API_SPECIFICATION.md.
 * El guard JWT y el guard de roles son globales; cada operación declara aquí
 * los permisos correspondientes a docs/openapi.yaml.
 */
@Controller('personal')
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  }),
)
export class PersonalController {
  constructor(private readonly personalService: PersonalService) {}

  @Post('drivers')
  @Roles(roles.ADMIN)
  createDriver(@Body() dto: CreateDriverDto) {
    return this.personalService.createDriver(dto);
  }

  @Get('drivers')
  @Roles(roles.ADMIN, roles.OPERATOR)
  findDrivers(@Query() query: ListDriversQueryDto) {
    return this.personalService.findDrivers(query);
  }

  @Get('drivers/:id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  findDriver(@Param('id', ParseUUIDPipe) id: string) {
    return this.personalService.findDriver(id);
  }

  @Patch('drivers/:id')
  @Roles(roles.ADMIN)
  updateDriver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDriverDto,
  ) {
    return this.personalService.updateDriver(id, dto);
  }

  @Delete('drivers/:id')
  @Roles(roles.ADMIN)
  deactivateDriver(@Param('id', ParseUUIDPipe) id: string) {
    return this.personalService.deactivateDriver(id);
  }

  @Post('crew-members')
  @Roles(roles.ADMIN)
  createCrewMember(@Body() dto: CreateCrewMemberDto) {
    return this.personalService.createCrewMember(dto);
  }

  @Get('crew-members')
  @Roles(roles.ADMIN, roles.OPERATOR)
  findCrewMembers(@Query() query: ListCrewMembersQueryDto) {
    return this.personalService.findCrewMembers(query);
  }

  @Get('crew-members/:id')
  @Roles(roles.ADMIN, roles.OPERATOR)
  findCrewMember(@Param('id', ParseUUIDPipe) id: string) {
    return this.personalService.findCrewMember(id);
  }

  @Patch('crew-members/:id')
  @Roles(roles.ADMIN)
  updateCrewMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCrewMemberDto,
  ) {
    return this.personalService.updateCrewMember(id, dto);
  }

  @Delete('crew-members/:id')
  @Roles(roles.ADMIN)
  deactivateCrewMember(@Param('id', ParseUUIDPipe) id: string) {
    return this.personalService.deactivateCrewMember(id);
  }
}
