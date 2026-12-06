import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { CrewMember } from './entities/crew-member.entity';
import { Driver } from './entities/driver.entity';
import { StaffAvailability } from './entities/staff-availability.entity';
import { CrewMemberAvailabilityController } from './crew-member-availability.controller';
import { DriverAvailabilityController } from './driver-availability.controller';
import { PersonalController } from './personal.controller';
import { PersonalService } from './personal.service';
import { StaffAvailabilityService } from './staff-availability.service';

@Module({
  imports: [TypeOrmModule.forFeature([Driver, CrewMember, StaffAvailability])],
  controllers: [
    PersonalController,
    DriverAvailabilityController,
    CrewMemberAvailabilityController,
  ],
  providers: [
    PersonalService,
    StaffAvailabilityService,
    ContextoAuditoriaService,
  ],
  // Cuadrillas depende del personal operativo.
  exports: [PersonalService, StaffAvailabilityService, TypeOrmModule],
})
export class PersonalModule {}
