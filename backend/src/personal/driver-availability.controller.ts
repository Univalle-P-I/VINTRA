import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import {
  DriverAvailabilityQueryDto,
  ReplaceDriverAvailabilityDto,
} from './dto/driver-availability.dto';
import { DriverAvailabilityService } from './driver-availability.service';

@Controller('drivers/:driverId/availability')
@Roles(roles.ADMIN, roles.OPERATOR)
export class DriverAvailabilityController {
  constructor(
    private readonly availabilityService: DriverAvailabilityService,
  ) {}

  @Get()
  get(
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Query() query: DriverAvailabilityQueryDto,
  ) {
    return this.availabilityService.get(driverId, query);
  }

  @Put()
  replace(
    @Param('driverId', ParseUUIDPipe) driverId: string,
    @Query() query: DriverAvailabilityQueryDto,
    @Body() dto: ReplaceDriverAvailabilityDto,
  ) {
    return this.availabilityService.replace(driverId, query, dto);
  }
}
