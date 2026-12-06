import { ConflictException, NotFoundException } from '@nestjs/common';
import type { EntityManager, Repository } from 'typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { CrewMember } from './entities/crew-member.entity';
import { Driver } from './entities/driver.entity';
import { StaffAvailability } from './entities/staff-availability.entity';
import { StaffAvailabilityService } from './staff-availability.service';

const DRIVER_ID = 'driver-1';
const MEMBER_ID = 'member-1';
const CREW_ID = 'crew-1';
const ACTOR_ID = 'actor-1';
const REQUEST_IP = '127.0.0.1';

const window = (startAt: string, endAt: string, isAvailable = true) => ({
  id: `${startAt}-${endAt}`,
  startAt: new Date(startAt),
  endAt: new Date(endAt),
  isAvailable,
});

function createHarness() {
  const driverRepository = {
    existsBy: jest.fn().mockResolvedValue(true),
    findOne: jest.fn().mockResolvedValue({ id: DRIVER_ID }),
  };
  const crewMemberRepository = {
    existsBy: jest.fn().mockResolvedValue(true),
    findOne: jest.fn().mockResolvedValue({ id: MEMBER_ID }),
    find: jest.fn().mockResolvedValue([]),
  };
  const availabilityRepository = {
    find: jest.fn().mockResolvedValue([]),
    delete: jest.fn().mockResolvedValue(undefined),
    insert: jest.fn().mockResolvedValue(undefined),
  };
  const manager = {
    query: jest.fn().mockResolvedValue([]),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === Driver) return driverRepository;
      if (entity === CrewMember) return crewMemberRepository;
      if (entity === StaffAvailability) return availabilityRepository;
      throw new Error('Repositorio inesperado.');
    }),
  };
  const transaction = jest.fn(
    async (callback: (manager: EntityManager) => Promise<unknown>) =>
      callback(manager as unknown as EntityManager),
  );
  const availabilityRepoWithManager = {
    ...availabilityRepository,
    manager: { transaction },
  };
  manager.getRepository.mockImplementation((entity: unknown) => {
    if (entity === StaffAvailability) return availabilityRepoWithManager;
    if (entity === Driver) return driverRepository;
    if (entity === CrewMember) return crewMemberRepository;
    throw new Error('Repositorio inesperado.');
  });

  const service = new StaffAvailabilityService(
    driverRepository as unknown as Repository<Driver>,
    crewMemberRepository as unknown as Repository<CrewMember>,
    availabilityRepoWithManager as unknown as Repository<StaffAvailability>,
    new ContextoAuditoriaService(),
  );

  return {
    service,
    driverRepository,
    crewMemberRepository,
    availabilityRepository: availabilityRepoWithManager,
    manager: manager as unknown as EntityManager,
    transaction,
  };
}

describe('StaffAvailabilityService', () => {
  const range = {
    from: '2026-12-07T08:00:00Z',
    to: '2026-12-07T12:00:00Z',
  };

  it('reads availability for drivers and crew members in the requested range', async () => {
    const harness = createHarness();
    const existing = window(range.from, '2026-12-07T10:00:00Z');
    harness.availabilityRepository.find.mockResolvedValue([existing]);

    await expect(harness.service.getDriver(DRIVER_ID, range)).resolves.toEqual({
      driverId: DRIVER_ID,
      windows: [
        {
          startAt: '2026-12-07T08:00:00.000Z',
          endAt: '2026-12-07T10:00:00.000Z',
          isAvailable: true,
        },
      ],
    });

    await expect(
      harness.service.getCrewMember(MEMBER_ID, range),
    ).resolves.toMatchObject({ crewMemberId: MEMBER_ID });
    expect(harness.driverRepository.existsBy).toHaveBeenCalledWith({
      id: DRIVER_ID,
    });
    expect(harness.crewMemberRepository.existsBy).toHaveBeenCalledWith({
      id: MEMBER_ID,
    });
  });

  it('rejects a missing subject and an invalid availability range', async () => {
    const harness = createHarness();
    harness.driverRepository.existsBy.mockResolvedValue(false);

    await expect(
      harness.service.getDriver(DRIVER_ID, range),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      harness.service.getDriver(DRIVER_ID, {
        from: range.to,
        to: range.from,
      }),
    ).rejects.toThrow('El rango de disponibilidad no es válido.');
  });

  it('replaces only the requested portion and preserves windows outside it', async () => {
    const harness = createHarness();
    const existing = window('2026-12-07T08:00:00Z', '2026-12-07T12:00:00Z');
    const saved = [
      window('2026-12-07T08:00:00Z', '2026-12-07T09:00:00Z'),
      window('2026-12-07T11:00:00Z', '2026-12-07T12:00:00Z'),
      window('2026-12-07T09:00:00Z', '2026-12-07T10:00:00Z', false),
    ];
    harness.availabilityRepository.find
      .mockResolvedValueOnce([existing])
      .mockResolvedValueOnce(saved);

    await expect(
      harness.service.replaceDriver(
        DRIVER_ID,
        {
          from: '2026-12-07T09:00:00Z',
          to: '2026-12-07T11:00:00Z',
        },
        {
          driverId: DRIVER_ID,
          windows: [
            {
              startAt: '2026-12-07T09:00:00Z',
              endAt: '2026-12-07T10:00:00Z',
              isAvailable: false,
            },
          ],
        },
        ACTOR_ID,
        REQUEST_IP,
      ),
    ).resolves.toMatchObject({
      driverId: DRIVER_ID,
      windows: expect.any(Array),
    });

    expect(harness.driverRepository.findOne).toHaveBeenCalled();
    expect(harness.availabilityRepository.delete).toHaveBeenCalledWith([
      existing.id,
    ]);
    expect(harness.availabilityRepository.insert).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ driverId: DRIVER_ID, isAvailable: false }),
      ]),
    );
    expect(harness.manager.query.mock.calls).toHaveLength(2);
  });

  it('rejects a body ID that does not match the route and missing subject during replacement', async () => {
    const harness = createHarness();

    await expect(
      harness.service.replaceDriver(
        DRIVER_ID,
        range,
        { driverId: MEMBER_ID, windows: [] },
        ACTOR_ID,
        REQUEST_IP,
      ),
    ).rejects.toThrow('El personal del cuerpo no coincide con la ruta.');

    harness.driverRepository.findOne.mockResolvedValue(null);
    await expect(
      harness.service.replaceDriver(
        DRIVER_ID,
        range,
        { driverId: DRIVER_ID, windows: [] },
        ACTOR_ID,
        REQUEST_IP,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires full driver availability and checks each active crew member', async () => {
    const harness = createHarness();
    const startAt = new Date(range.from);
    const endAt = new Date(range.to);
    const covered = window(range.from, range.to);

    harness.availabilityRepository.find.mockResolvedValueOnce([]);
    await expect(
      harness.service.assertAssignmentAvailable(
        harness.manager,
        DRIVER_ID,
        null,
        startAt,
        endAt,
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    harness.availabilityRepository.find
      .mockResolvedValueOnce([covered])
      .mockResolvedValueOnce([covered]);
    harness.crewMemberRepository.find.mockResolvedValueOnce([]);
    await expect(
      harness.service.assertAssignmentAvailable(
        harness.manager,
        DRIVER_ID,
        CREW_ID,
        startAt,
        endAt,
      ),
    ).resolves.toBeUndefined();

    harness.availabilityRepository.find
      .mockResolvedValueOnce([covered])
      .mockResolvedValueOnce([]);
    harness.crewMemberRepository.find.mockResolvedValueOnce([
      { id: MEMBER_ID },
    ]);
    await expect(
      harness.service.assertAssignmentAvailable(
        harness.manager,
        DRIVER_ID,
        CREW_ID,
        startAt,
        endAt,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
