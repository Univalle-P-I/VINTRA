import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getMetadataArgsStorage } from 'typeorm';
import { CrewMember } from './entities/crew-member.entity';
import { Driver } from './entities/driver.entity';
import { StaffAvailability } from './entities/staff-availability.entity';
import { CrewMemberAvailabilityController } from './crew-member-availability.controller';
import { DriverAvailabilityController } from './driver-availability.controller';
import { PersonalController } from './personal.controller';
import { PersonalModule } from './personal.module';
import { PersonalService } from './personal.service';
import { StaffAvailabilityService } from './staff-availability.service';

describe('PersonalModule', () => {
  it('carga el módulo y resuelve sus dependencias', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [PersonalModule],
    })
      .overrideProvider(getRepositoryToken(Driver))
      .useValue({})
      .overrideProvider(getRepositoryToken(CrewMember))
      .useValue({})
      .overrideProvider(getRepositoryToken(StaffAvailability))
      .useValue({})
      .compile();

    expect(moduleRef.get(PersonalService)).toBeInstanceOf(PersonalService);
    expect(moduleRef.get(StaffAvailabilityService)).toBeInstanceOf(
      StaffAvailabilityService,
    );
    expect(moduleRef.get(PersonalController)).toBeInstanceOf(
      PersonalController,
    );
    expect(moduleRef.get(DriverAvailabilityController)).toBeInstanceOf(
      DriverAvailabilityController,
    );
    expect(moduleRef.get(CrewMemberAvailabilityController)).toBeInstanceOf(
      CrewMemberAvailabilityController,
    );
  });

  it('mapea las entidades a las tablas del esquema', () => {
    const tables = getMetadataArgsStorage().tables;
    const tableOf = (target: unknown) =>
      tables.find((table) => table.target === target)?.name;

    expect(tableOf(Driver)).toBe('driver');
    expect(tableOf(CrewMember)).toBe('crew_member');
    expect(tableOf(StaffAvailability)).toBe('staff_availability');
  });
});
