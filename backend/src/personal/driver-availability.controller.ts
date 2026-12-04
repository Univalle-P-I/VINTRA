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
import { ReplaceDriverAvailabilityDto } from './dto/replace-driver-availability.dto';
import { StaffAvailabilityService } from './staff-availability.service';

@ApiTags('Personal')
@ApiBearerAuth()
@Controller('drivers/:driverId/availability')
export class DriverAvailabilityController {
  constructor(
    private readonly availabilityService: StaffAvailabilityService,
  ) {}

  @Get()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({ description: 'Ventanas de disponibilidad del conductor.' })
  get(
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Query() query: AvailabilityRangeQueryDto,
  ) {
    return this.availabilityService.getDriver(driverId, query);
  }

  @Put()
  @Roles(roles.ADMIN, roles.OPERATOR)
  @ApiOkResponse({
    description: 'Ventanas reemplazadas en el rango solicitado.',
  })
  replace(
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Query() query: AvailabilityRangeQueryDto,
    @Body() dto: ReplaceDriverAvailabilityDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.availabilityService.replaceDriver(
      driverId,
      query,
      dto,
      actor.id,
      requestIp,
    );
  }
}
