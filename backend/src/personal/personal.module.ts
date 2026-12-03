import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CrewMember } from './entities/crew-member.entity';
import { CrewMemberAvailability } from './entities/crew-member-availability.entity';
import { DriverAvailability } from './entities/driver-availability.entity';
import { Driver } from './entities/driver.entity';
import { DriverAvailabilityController } from './driver-availability.controller';
import { DriverAvailabilityService } from './driver-availability.service';
import { CrewMemberAvailabilityController } from './crew-member-availability.controller';
import { CrewMemberAvailabilityService } from './crew-member-availability.service';
import { PersonalController } from './personal.controller';
import { PersonalService } from './personal.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Driver,
      CrewMember,
      DriverAvailability,
      CrewMemberAvailability,
    ]),
  ],
  controllers: [
    PersonalController,
    DriverAvailabilityController,
    CrewMemberAvailabilityController,
  ],
  providers: [
    PersonalService,
    DriverAvailabilityService,
    CrewMemberAvailabilityService,
  ],
  // Cuadrillas depende del personal operativo.
  exports: [PersonalService, TypeOrmModule],
})
export class PersonalModule {}
