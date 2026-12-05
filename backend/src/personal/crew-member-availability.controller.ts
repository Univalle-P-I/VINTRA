import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { AvailabilityRangeQueryDto } from './dto/availability-range-query.dto';
import { ReplaceCrewMemberAvailabilityDto } from './dto/replace-crew-member-availability.dto';
import { StaffAvailabilityService } from './staff-availability.service';

@ApiTags('Personal')
@ApiBearerAuth()
@Controller('crew-members/:crewMemberId/availability')
export class CrewMemberAvailabilityController {
  constructor(
    private readonly availabilityService: StaffAvailabilityService,
  ) {}

  @Get()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({
    description: 'Ventanas de disponibilidad del integrante de cuadrilla.',
  })
  get(
    @Param('crewMemberId', ParseUUIDPipe) crewMemberId: string,
    @Query() query: AvailabilityRangeQueryDto,
  ) {
    return this.availabilityService.getCrewMember(crewMemberId, query);
  }

  @Put()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({
    description: 'Ventanas reemplazadas en el rango solicitado.',
  })
  replace(
    @Param('crewMemberId', ParseUUIDPipe) crewMemberId: string,
    @Query() query: AvailabilityRangeQueryDto,
    @Body() dto: ReplaceCrewMemberAvailabilityDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.availabilityService.replaceCrewMember(
      crewMemberId,
      query,
      dto,
      actor.id,
      requestIp,
    );
  }
}
