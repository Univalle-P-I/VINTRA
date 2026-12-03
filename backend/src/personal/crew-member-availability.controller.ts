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
  CrewMemberAvailabilityQueryDto,
  ReplaceCrewMemberAvailabilityDto,
} from './dto/crew-member-availability.dto';
import { CrewMemberAvailabilityService } from './crew-member-availability.service';

@Controller('crew-members/:crewMemberId/availability')
@Roles(roles.ADMIN, roles.OPERATOR)
export class CrewMemberAvailabilityController {
  constructor(
    private readonly availabilityService: CrewMemberAvailabilityService,
  ) {}

  @Get()
  get(
    @Param('crewMemberId', ParseUUIDPipe) crewMemberId: string,
    @Query() query: CrewMemberAvailabilityQueryDto,
  ) {
    return this.availabilityService.get(crewMemberId, query);
  }

  @Put()
  replace(
    @Param('crewMemberId', ParseUUIDPipe) crewMemberId: string,
    @Query() query: CrewMemberAvailabilityQueryDto,
    @Body() dto: ReplaceCrewMemberAvailabilityDto,
  ) {
    return this.availabilityService.replace(crewMemberId, query, dto);
  }
}
