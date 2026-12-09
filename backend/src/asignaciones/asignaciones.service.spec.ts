import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { roles } from '../common/enums/roles.enum';
import { Crew } from '../cuadrillas/entities/crew.entity';
import { MicrorouteSchedule } from '../horarios/entities/microroute-schedule.entity';
import { Schedule } from '../horarios/entities/schedule.entity';
import { CrewMember } from '../personal/entities/crew-member.entity';
import { Driver } from '../personal/entities/driver.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { StaffAvailabilityService } from '../personal/staff-availability.service';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import {
  EstadoVehiculo,
  Vehiculo,
} from '../vehiculos/entidades/vehiculo.entity';
import { AsignacionesService } from './asignaciones.service';
import { Assignment, AssignmentStatus } from './entities/assignment.entity';

const DRIVER_ID = 'driver-1';
const ROUTE_ID = 'route-1';
const SCHEDULE_ID = 'schedule-1';
const LINK_ID = 'link-1';
const VEHICLE_ID = 'vehicle-1';
const ASSIGNMENT_ID = 'assignment-1';
const ACTOR_ID = 'actor-1';
const START = new Date('2026-12-07T11:00:00.000Z');
const END = new Date('2026-12-07T15:00:00.000Z');

function createAssignmentFixture() {
  const crew = {
    id: 'crew-1',
    name: 'Cuadrilla Norte',
    isActive: true,
    members: [],
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    updatedAt: new Date('2026-12-01T00:00:00.000Z'),
  } as Crew;
  const driver = {
    id: DRIVER_ID,
    userAccountId: ACTOR_ID,
    crewId: null,
    crew: null,
    isActive: true,
    endedAt: null,
  } as Driver & { crew?: Crew | null };
  const schedule = {
    id: SCHEDULE_ID,
    name: 'Mañana',
    startTime: '06:00:00',
    endTime: '10:00:00',
    isActive: true,
  } as Schedule;
  const microroute = {
    id: ROUTE_ID,
    nombre: 'Ruta Centro',
    codigo: 'MR-01',
    macroruta: { id: 'macro-1', nombre: 'Macroruta Centro', codigo: 'MAC-01' },
    activo: true,
  } as Microruta;
  const microrouteSchedule = {
    id: LINK_ID,
    dayOfWeek: 1,
    isActive: true,
    schedule,
    microroute,
  } as MicrorouteSchedule & {
    schedule: Schedule;
    microroute: Microruta;
  };
  const vehicle = {
    id: VEHICLE_ID,
    placa: 'ABC123',
    tipoVehiculo: { id: 'type-1', codigo: 'COMPACT', nombre: 'Compactador' },
    capacidadKg: '1200',
    capacidadYd3: '15',
    activo: true,
    estado: EstadoVehiculo.DISPONIBLE,
  } as Vehiculo;
  const assignment = {
    id: ASSIGNMENT_ID,
    driver,
    microrouteSchedule,
    vehicle,
    assignmentStatus: AssignmentStatus.SCHEDULED,
    scheduledStartAt: START,
    scheduledEndAt: END,
    startedAt: null,
    endedAt: null,
    isActive: true,
  } as Assignment;

  return {
    crew,
    driver,
    schedule,
    microroute,
    microrouteSchedule,
    vehicle,
    assignment,
  };
}

function createQueryBuilder(rows: Assignment[] = []) {
  return {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
    setLock: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(rows[0] ?? null),
  };
}

function createHarness() {
  const fixture = createAssignmentFixture();
  const conflictsBuilder = createQueryBuilder();
  conflictsBuilder.getOne = jest.fn().mockResolvedValue(fixture.assignment);

  const listingBuilder = createQueryBuilder([fixture.assignment]);
  const assignmentRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(listingBuilder),
    findOne: jest.fn().mockResolvedValue(fixture.assignment),
  };
  const userAccountRepository = {
    findOne: jest.fn().mockResolvedValue({
      id: ACTOR_ID,
      firstName: 'Ana',
      lastName: 'García',
    }),
    find: jest.fn().mockResolvedValue([
      { id: ACTOR_ID, firstName: 'Ana', lastName: 'García' },
    ]),
  };
  const microrutasService = {
    obtenerContrato: jest.fn().mockResolvedValue({
      geom: {
        type: 'MultiLineString',
        coordinates: [[[-77.0, 3.8], [-77.1, 3.9]]],
      },
      neighborhoods: [
        {
          id: 'route-neighborhood-1',
          microrouteId: ROUTE_ID,
          neighborhoodId: 'neighborhood-1',
          orderVisit: 1,
          neighborhood: { id: 'neighborhood-1', name: 'Centro' },
        },
      ],
    }),
  };
  const managerAssignmentRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(conflictsBuilder),
    findOne: jest.fn().mockResolvedValue(fixture.assignment),
    create: jest.fn((value: Partial<Assignment>) => value),
    save: jest.fn(async (value: Partial<Assignment>) =>
      Object.assign({}, fixture.assignment, value, { id: ASSIGNMENT_ID }),
    ),
  };
  const driverRepository = {
    findOne: jest.fn().mockResolvedValue(fixture.driver),
  };
  const microrouteScheduleRepository = {
    findOne: jest.fn().mockResolvedValue(fixture.microrouteSchedule),
  };
  const vehicleRepository = {
    findOne: jest.fn().mockResolvedValue(fixture.vehicle),
    save: jest.fn(),
  };
  const logRepository = {
    find: jest.fn().mockResolvedValue([]),
  };
  const manager = {
    query: jest.fn(async (query: string) =>
      query.includes('FROM driver')
        ? [{ id: DRIVER_ID, crew_id: fixture.driver.crewId }]
        : [],
    ),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === Assignment) return managerAssignmentRepository;
      if (entity === Driver) return driverRepository;
      if (entity === MicrorouteSchedule) return microrouteScheduleRepository;
      if (entity === Vehiculo) return vehicleRepository;
      if (entity === Schedule) return { findOne: jest.fn() };
      if (entity === UserAccount) return userAccountRepository;
      if (entity === Microruta) return { findOneBy: jest.fn() };
      if (entity === Crew) return { findOne: jest.fn() };
      throw new Error('Repositorio inesperado.');
    }),
  };
  const transaction = jest.fn(
    async (
      callback: (
        manager: typeof managerAssignmentRepository,
      ) => Promise<unknown>,
    ) => callback(manager as unknown as typeof managerAssignmentRepository),
  );
  const dataSource = {
    manager,
    transaction,
  };
  const staffAvailabilityService = {
    assertAssignmentAvailable: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AsignacionesService(
    assignmentRepository as never,
    logRepository as never,
    userAccountRepository as never,
    dataSource as never,
    staffAvailabilityService as unknown as StaffAvailabilityService,
    microrutasService as never,
    new ContextoAuditoriaService(),
  );

  return {
    service,
    fixture,
    assignmentRepository,
    userAccountRepository,
    microrutasService,
    managerAssignmentRepository,
    driverRepository,
    microrouteScheduleRepository,
    vehicleRepository,
    logRepository,
    conflictsBuilder,
    listingBuilder,
    manager,
    transaction,
    staffAvailabilityService,
  };
}

const admin: AuthenticatedUser = {
  id: ACTOR_ID,
  roles: [roles.ADMIN],
} as AuthenticatedUser;

describe('AsignacionesService', () => {
  it('lists filtered assignments and returns normalized response data', async () => {
    const harness = createHarness();

    await expect(
      harness.service.listar({
        from: '2026-12-07T10:00:00Z',
        to: '2026-12-07T16:00:00Z',
        crewId: 'crew-1',
        driverId: DRIVER_ID,
        vehicleId: VEHICLE_ID,
        microrouteId: ROUTE_ID,
        page: 2,
        limit: 50,
      }),
    ).resolves.toMatchObject([
      {
        id: ASSIGNMENT_ID,
        driverId: DRIVER_ID,
        driver: { id: DRIVER_ID, fullName: 'Ana García' },
        vehicle: { id: VEHICLE_ID, plate: 'ABC123' },
        microroute: { id: ROUTE_ID, name: 'Ruta Centro' },
      },
    ]);
    expect(harness.listingBuilder.skip).toHaveBeenCalledWith(50);
    expect(harness.listingBuilder.take).toHaveBeenCalledWith(50);
    expect(harness.listingBuilder.andWhere).toHaveBeenCalledTimes(6);
    expect(harness.listingBuilder.andWhere).toHaveBeenCalledWith(
      'driver.id = :driverId',
      { driverId: DRIVER_ID },
    );
    expect(harness.conflictsBuilder.getMany).toHaveBeenCalled();
  });

  it('filters assignments by driver and status', async () => {
    const harness = createHarness();

    await harness.service.listar({
      driverId: DRIVER_ID,
      assignmentStatus: AssignmentStatus.IN_PROGRESS,
    });

    expect(harness.listingBuilder.andWhere).toHaveBeenCalledWith(
      'driver.id = :driverId',
      { driverId: DRIVER_ID },
    );
    expect(harness.listingBuilder.andWhere).toHaveBeenCalledWith(
      'assignment.assignmentStatus = :assignmentStatus',
      { assignmentStatus: AssignmentStatus.IN_PROGRESS },
    );
  });

  it.each(['list', 'mine'])(
    'batches conflict lookups for multiple %s assignments',
    async (source) => {
      const harness = createHarness();
      const secondAssignment = Object.assign(
        {},
        harness.fixture.assignment,
        {
          id: 'assignment-2',
          driver: Object.assign({}, harness.fixture.driver, {
            id: 'driver-2',
            crewId: null,
            crew: null,
          }),
          vehicle: Object.assign({}, harness.fixture.vehicle, {
            id: 'vehicle-2',
            placa: 'XYZ789',
          }),
          scheduledStartAt: new Date('2026-12-07T16:00:00.000Z'),
          scheduledEndAt: new Date('2026-12-07T18:00:00.000Z'),
        },
      ) as Assignment;
      const conflictingAssignment = Object.assign(
        {},
        harness.fixture.assignment,
        {
          id: 'assignment-existing',
          driver: Object.assign({}, harness.fixture.driver, {
            id: 'driver-existing',
            crewId: null,
            crew: null,
          }),
          scheduledStartAt: new Date('2026-12-07T12:00:00.000Z'),
          scheduledEndAt: new Date('2026-12-07T13:00:00.000Z'),
        },
      ) as Assignment;
      harness.listingBuilder.getMany.mockResolvedValue([
        harness.fixture.assignment,
        secondAssignment,
      ]);
      harness.conflictsBuilder.getMany.mockResolvedValue([
        harness.fixture.assignment,
        secondAssignment,
        conflictingAssignment,
      ]);

      const response =
        source === 'list'
          ? await harness.service.listar()
          : await harness.service.obtenerMias(
              { id: ACTOR_ID, roles: [roles.DRIVER] } as AuthenticatedUser,
              {},
            );

      expect(harness.listingBuilder.skip).toHaveBeenCalledWith(0);
      expect(harness.listingBuilder.take).toHaveBeenCalledWith(20);
      expect(response).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: ASSIGNMENT_ID,
            conflicts: ['VEHICLE_OVERLAP', 'MICROROUTE_OVERLAP'],
          }),
          expect.objectContaining({
            id: 'assignment-2',
            conflicts: [],
          }),
        ]),
      );
      expect(harness.conflictsBuilder.getMany).toHaveBeenCalledTimes(1);
      // Un solo `find` para todos los nombres de los conductores.
      expect(harness.userAccountRepository.find).toHaveBeenCalledTimes(1);
      expect(response[0]).toMatchObject({ driver: { fullName: 'Ana García' } });
    },
  );

  it('rejects invalid listing ranges', async () => {
    const harness = createHarness();

    await expect(
      harness.service.listar({
        from: '2026-12-08T10:00:00Z',
        to: '2026-12-07T10:00:00Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a scheduled assignment after checking availability and conflicts', async () => {
    const harness = createHarness();

    await expect(
      harness.service.crear(
        {
          driverId: DRIVER_ID,
          microrouteScheduleId: LINK_ID,
          vehicleId: VEHICLE_ID,
          scheduledStartAt: START.toISOString(),
          scheduledEndAt: END.toISOString(),
        },
        ACTOR_ID,
        '127.0.0.1',
      ),
    ).resolves.toMatchObject({
      id: ASSIGNMENT_ID,
      assignmentStatus: AssignmentStatus.SCHEDULED,
      conflicts: [],
    });

    expect(
      harness.staffAvailabilityService.assertAssignmentAvailable,
    ).toHaveBeenCalledWith(expect.anything(), DRIVER_ID, null, START, END);
    expect(harness.managerAssignmentRepository.save).toHaveBeenCalled();
    expect(harness.manager.query).toHaveBeenCalledWith(
      'SELECT id FROM microroute WHERE id = $1 FOR UPDATE',
      [ROUTE_ID],
    );
  });

  it.each([
    ['7 yd³ truck', '7YD', 'Camión de 7 yardas cúbicas'],
    ['12 yd³ truck', '12YD', 'Camión de 12 yardas cúbicas'],
  ])(
    'assigns a %s to an active microroute without territorial filtering',
    async (_, code, name) => {
      const harness = createHarness();
      harness.fixture.driver.crewId = harness.fixture.crew.id;
      harness.fixture.driver.crew = harness.fixture.crew;
      Object.assign(harness.fixture.vehicle, {
        tipoVehiculo: {
          id: `vehicle-type-${code.toLowerCase()}`,
          codigo: code,
          nombre: name,
          activo: true,
          creadoEn: START,
        },
      });

      await expect(
        harness.service.crear(
          {
            driverId: DRIVER_ID,
            microrouteScheduleId: LINK_ID,
            vehicleId: VEHICLE_ID,
            scheduledStartAt: START.toISOString(),
            scheduledEndAt: END.toISOString(),
          },
          ACTOR_ID,
          '127.0.0.1',
        ),
      ).resolves.toMatchObject({
        vehicleId: VEHICLE_ID,
        microrouteScheduleId: LINK_ID,
        assignmentStatus: AssignmentStatus.SCHEDULED,
      });

      expect(
        harness.staffAvailabilityService.assertAssignmentAvailable,
      ).toHaveBeenCalledWith(
        expect.anything(),
        DRIVER_ID,
        harness.fixture.crew.id,
        START,
        END,
      );
      expect(harness.conflictsBuilder.getMany).toHaveBeenCalled();
      expect(harness.vehicleRepository.save).not.toHaveBeenCalled();
      expect(harness.managerAssignmentRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          vehicle: { id: VEHICLE_ID },
          assignmentStatus: AssignmentStatus.SCHEDULED,
        }),
      );
    },
  );

  it('rejects invalid initial status and non-positive date intervals', async () => {
    const harness = createHarness();
    const dto = {
      driverId: DRIVER_ID,
      microrouteScheduleId: LINK_ID,
      vehicleId: VEHICLE_ID,
      scheduledStartAt: START.toISOString(),
      scheduledEndAt: END.toISOString(),
    };

    await expect(
      harness.service.crear(
        { ...dto, assignmentStatus: AssignmentStatus.COMPLETED },
        ACTOR_ID,
        '',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      harness.service.crear(
        { ...dto, scheduledEndAt: START.toISOString() },
        ACTOR_ID,
        '',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(harness.transaction).not.toHaveBeenCalled();
  });

  it('rejects missing and inactive resources before persisting', async () => {
    const harness = createHarness();
    const dto = {
      driverId: DRIVER_ID,
      microrouteScheduleId: LINK_ID,
      vehicleId: VEHICLE_ID,
      scheduledStartAt: START.toISOString(),
      scheduledEndAt: END.toISOString(),
    };

    harness.driverRepository.findOne.mockResolvedValueOnce(null);
    await expect(
      harness.service.crear(dto, ACTOR_ID, ''),
    ).rejects.toBeInstanceOf(NotFoundException);

    harness.vehicleRepository.findOne.mockResolvedValue({
      id: harness.fixture.vehicle.id,
      placa: harness.fixture.vehicle.placa,
      activo: false,
      estado: harness.fixture.vehicle.estado,
    } as Vehiculo);
    await expect(
      harness.service.crear(dto, ACTOR_ID, ''),
    ).rejects.toBeInstanceOf(ConflictException);

    harness.vehicleRepository.findOne.mockResolvedValue(
      harness.fixture.vehicle,
    );
    harness.microrouteScheduleRepository.findOne.mockResolvedValue({
      id: harness.fixture.microrouteSchedule.id,
      dayOfWeek: harness.fixture.microrouteSchedule.dayOfWeek,
      isActive: false,
      schedule: harness.fixture.schedule,
      microroute: harness.fixture.microroute,
    } as MicrorouteSchedule);
    await expect(
      harness.service.crear(dto, ACTOR_ID, ''),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns an assignment to an authorized actor and hides another driver’s assignment', async () => {
    const harness = createHarness();

    await expect(
      harness.service.obtener(ASSIGNMENT_ID, admin),
    ).resolves.toMatchObject({ id: ASSIGNMENT_ID });
    await expect(
      harness.service.obtener(ASSIGNMENT_ID, {
        id: 'other-user',
        roles: [roles.DRIVER],
      } as AuthenticatedUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('builds a work order from the current assignment relations without checking resource availability', async () => {
    const harness = createHarness();
    const crewMember = {
      id: 'member-1',
      fullName: 'Luis Operario',
      isActive: true,
    } as CrewMember;
    const inactiveMember = {
      id: 'member-2',
      fullName: 'Miembro Inactivo',
      isActive: false,
    } as CrewMember;
    harness.fixture.crew.members = [crewMember, inactiveMember];
    harness.fixture.driver.crewId = harness.fixture.crew.id;
    harness.fixture.driver.crew = harness.fixture.crew;
    harness.fixture.assignment.assignmentStatus = AssignmentStatus.IN_PROGRESS;

    await expect(
      harness.service.obtenerOrdenTrabajo(ASSIGNMENT_ID, admin),
    ).resolves.toMatchObject({
      id: ASSIGNMENT_ID,
      assignmentStatus: AssignmentStatus.IN_PROGRESS,
      schedule: {
        date: '2026-12-07',
        dayOfWeek: 1,
        shift: {
          name: 'Mañana',
          startTime: '06:00:00',
          endTime: '10:00:00',
        },
      },
      execution: {
        scheduledStartAt: START.toISOString(),
        scheduledEndAt: END.toISOString(),
      },
      driver: { id: DRIVER_ID, fullName: 'Ana García' },
      vehicle: {
        id: VEHICLE_ID,
        plate: 'ABC123',
        type: { id: 'type-1', code: 'COMPACT', name: 'Compactador' },
        capacityKg: '1200',
        capacityYd3: '15',
      },
      crew: {
        id: 'crew-1',
        name: 'Cuadrilla Norte',
        members: [{ id: 'member-1', fullName: 'Luis Operario' }],
      },
      route: {
        microrouteScheduleId: LINK_ID,
        id: ROUTE_ID,
        name: 'Ruta Centro',
        code: 'MR-01',
        macroRouteId: 'macro-1',
        macroRouteName: 'Macroruta Centro',
        macroRouteCode: 'MAC-01',
        geometry: {
          type: 'MultiLineString',
          coordinates: [[[-77.0, 3.8], [-77.1, 3.9]]],
        },
        neighborhoods: [
          {
            id: 'route-neighborhood-1',
            microrouteId: ROUTE_ID,
            neighborhoodId: 'neighborhood-1',
            orderVisit: 1,
            neighborhood: { id: 'neighborhood-1', name: 'Centro' },
          },
        ],
      },
    });

    expect(harness.assignmentRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        relations: {
          driver: { crew: { members: true } },
          microrouteSchedule: {
            microroute: { macroruta: true },
            schedule: true,
          },
          vehicle: { tipoVehiculo: true },
        },
      }),
    );
    expect(harness.conflictsBuilder.getMany).not.toHaveBeenCalled();
    expect(
      harness.staffAvailabilityService.assertAssignmentAvailable,
    ).not.toHaveBeenCalled();
    expect(harness.microrutasService.obtenerContrato).toHaveBeenCalledWith(
      ROUTE_ID,
    );
  });

  it('returns not found for missing or unauthorized work orders', async () => {
    const harness = createHarness();
    harness.assignmentRepository.findOne.mockResolvedValueOnce(null);

    await expect(
      harness.service.obtenerOrdenTrabajo(ASSIGNMENT_ID, admin),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      harness.service.obtenerOrdenTrabajo(ASSIGNMENT_ID, {
        id: 'other-user',
        roles: [roles.DRIVER],
      } as AuthenticatedUser),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(harness.userAccountRepository.findOne).not.toHaveBeenCalled();
  });

  it('does not expose orders for cancelled or inactive assignments', async () => {
    const harness = createHarness();

    harness.fixture.assignment.assignmentStatus = AssignmentStatus.CANCELLED;
    await expect(
      harness.service.obtenerOrdenTrabajo(ASSIGNMENT_ID, admin),
    ).rejects.toBeInstanceOf(ConflictException);

    harness.fixture.assignment.assignmentStatus = AssignmentStatus.COMPLETED;
    harness.fixture.assignment.isActive = false;
    await expect(
      harness.service.obtenerOrdenTrabajo(ASSIGNMENT_ID, admin),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('reports a missing assignment when the update lock cannot be acquired', async () => {
    const harness = createHarness();
    harness.conflictsBuilder.getOne.mockResolvedValueOnce(null);

    await expect(
      harness.service.actualizar(
        ASSIGNMENT_ID,
        { assignmentStatus: AssignmentStatus.CANCELLED },
        ACTOR_ID,
        '',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(harness.conflictsBuilder.setLock).toHaveBeenCalledWith(
      'pessimistic_write',
    );
    expect(harness.conflictsBuilder.where).toHaveBeenCalledWith(
      'assignment.id = :id',
      { id: ASSIGNMENT_ID },
    );
    expect(harness.managerAssignmentRepository.save).not.toHaveBeenCalled();
  });

  it('updates non-reserving assignments and rejects empty or inconsistent updates', async () => {
    const harness = createHarness();

    await expect(
      harness.service.actualizar(ASSIGNMENT_ID, {}, ACTOR_ID, ''),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      harness.service.actualizar(
        ASSIGNMENT_ID,
        { endedAt: '2026-12-07T16:00:00Z' },
        ACTOR_ID,
        '',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    harness.fixture.assignment.startedAt = null;
    harness.fixture.assignment.endedAt = null;
    await expect(
      harness.service.actualizar(
        ASSIGNMENT_ID,
        { assignmentStatus: AssignmentStatus.CANCELLED },
        ACTOR_ID,
        '',
      ),
    ).resolves.toMatchObject({ assignmentStatus: AssignmentStatus.CANCELLED });
  });

  it('lists the authenticated driver’s assignments for a requested day', async () => {
    const harness = createHarness();

    await expect(
      harness.service.obtenerMias(
        { id: ACTOR_ID, roles: [roles.DRIVER] } as AuthenticatedUser,
        { date: '2026-12-07' },
      ),
    ).resolves.toHaveLength(1);
    expect(harness.listingBuilder.andWhere).toHaveBeenCalledTimes(4);
  });

  it('returns assignment history in chronological order', async () => {
    const harness = createHarness();
    harness.logRepository.find.mockResolvedValue([
      {
        id: 'log-1',
        entityId: ASSIGNMENT_ID,
        actorId: ACTOR_ID,
        action: 'UPDATE',
        old: { assignmentStatus: 'SCHEDULED' },
        new: { assignmentStatus: 'COMPLETED' },
        requestIp: '127.0.0.1',
        createdAt: START,
      },
    ]);

    await expect(
      harness.service.obtenerHistorial(ASSIGNMENT_ID),
    ).resolves.toMatchObject([
      { id: 'log-1', entityId: ASSIGNMENT_ID, createdAt: START.toISOString() },
    ]);
  });
});
