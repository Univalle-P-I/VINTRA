import 'reflect-metadata';
import { Global, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, getMetadataArgsStorage } from 'typeorm';
import { CrewMember } from './entities/crew-member.entity';
import { CrewMemberAvailability } from './entities/crew-member-availability.entity';
import { DriverAvailability } from './entities/driver-availability.entity';
import { Driver } from './entities/driver.entity';
import { DriverAvailabilityController } from './driver-availability.controller';
import { DriverAvailabilityService } from './driver-availability.service';
import { CrewMemberAvailabilityController } from './crew-member-availability.controller';
import { CrewMemberAvailabilityService } from './crew-member-availability.service';
import { PersonalController } from './personal.controller';
import { PersonalModule } from './personal.module';
import { PersonalService } from './personal.service';

@Global()
@Module({
  providers: [{ provide: DataSource, useValue: {} }],
  exports: [DataSource],
})
class TestDatabaseModule {}

describe('PersonalModule', () => {
  it('carga el módulo y resuelve sus dependencias', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [TestDatabaseModule, PersonalModule],
    })
      .overrideProvider(getRepositoryToken(Driver))
      .useValue({})
      .overrideProvider(getRepositoryToken(CrewMember))
      .useValue({})
      .overrideProvider(getRepositoryToken(DriverAvailability))
      .useValue({})
      .overrideProvider(getRepositoryToken(CrewMemberAvailability))
      .useValue({})
      .compile();

    expect(moduleRef.get(PersonalService)).toBeInstanceOf(PersonalService);
    expect(moduleRef.get(PersonalController)).toBeInstanceOf(
      PersonalController,
    );
    expect(moduleRef.get(DriverAvailabilityService)).toBeInstanceOf(
      DriverAvailabilityService,
    );
    expect(moduleRef.get(DriverAvailabilityController)).toBeInstanceOf(
      DriverAvailabilityController,
    );
    expect(moduleRef.get(CrewMemberAvailabilityService)).toBeInstanceOf(
      CrewMemberAvailabilityService,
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
    expect(tableOf(DriverAvailability)).toBe('driver_availability');
    expect(tableOf(CrewMemberAvailability)).toBe('crew_member_availability');
  });
});
