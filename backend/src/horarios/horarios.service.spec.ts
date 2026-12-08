import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { QueryFailedError } from 'typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { HorariosService } from './horarios.service';
import { MicrorouteSchedule } from './entities/microroute-schedule.entity';
import { Schedule } from './entities/schedule.entity';

const ROUTE_ID = 'route-1';
const ACTOR_ID = 'actor-1';
const REQUEST_IP = '127.0.0.1';

function createHarness(
  route: Microruta | null = {
    id: ROUTE_ID,
    nombre: 'Ruta Centro',
    activo: true,
  } as Microruta,
) {
  const rows = [
    {
      id: 'schedule-1',
      name: 'Mañana',
      startTime: '06:00:00',
      endTime: '10:00:00',
      isActive: true,
      microrouteId: ROUTE_ID,
      microrouteName: 'Ruta Centro',
      daysOfWeek: '{5,1,3}',
      dayAssociations: [
        { dayOfWeek: 5, microrouteScheduleId: 'link-5' },
        { dayOfWeek: 1, microrouteScheduleId: 'link-1' },
        { dayOfWeek: 3, microrouteScheduleId: 'link-3' },
      ],
    },
  ];
  const queryBuilder = {
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
    addGroupBy: jest.fn().mockReturnThis(),
    having: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue(rows),
  };
  const scheduleRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    findOneBy: jest.fn().mockResolvedValue({ id: 'schedule-1', name: 'Mañana', startTime: '06:00:00', endTime: '10:00:00', isActive: true }),
  };
  const scheduleStore = {
    create: jest.fn((value: Partial<Schedule>) => value),
    findOne: jest.fn().mockResolvedValue({ id: 'schedule-1', name: 'Mañana', startTime: '06:00:00', endTime: '10:00:00', isActive: true }),
    save: jest.fn(async (value: Partial<Schedule>) => ({
      id: 'schedule-2',
      ...value,
    })),
  };
  const linkStore = {
    create: jest.fn((value: Partial<MicrorouteSchedule>) => value),
    find: jest.fn().mockResolvedValue([{ id: 'link-1', dayOfWeek: 1, isActive: true, schedule: { id: 'schedule-1' }, microroute: { id: ROUTE_ID } }]),
    save: jest.fn(async (value: Partial<MicrorouteSchedule> | Partial<MicrorouteSchedule>[]) => {
      const saveOne = (link: Partial<MicrorouteSchedule>) => ({
        ...link,
        id: link.id ?? `link-${link.dayOfWeek}`,
      });
      return Array.isArray(value) ? value.map(saveOne) : saveOne(value);
    }),
    save: jest.fn(async (values: Partial<MicrorouteSchedule>[]) =>
      values.map((value) => ({
        ...value,
        id: `link-${value.dayOfWeek}`,
      })),
    ),
  };
  const routeStore = {
    findOneBy: jest.fn().mockResolvedValue(route),
  };
  const manager = {
    query: jest.fn().mockResolvedValue([]),
    getRepository: jest.fn((entity: unknown) => {
      if (entity === Schedule) return scheduleStore;
      if (entity === MicrorouteSchedule) return linkStore;
      if (entity === Microruta) return routeStore;
      throw new Error('Repositorio inesperado.');
    }),
  };
  const transaction = jest.fn(
    async (callback: (manager: EntityManager) => Promise<unknown>) =>
      callback(manager as unknown as EntityManager),
  );
  const dataSource = { transaction };
  const service = new HorariosService(
    scheduleRepository as unknown as Repository<Schedule>,
    dataSource as unknown as DataSource,
    new ContextoAuditoriaService(),
  );

  return {
    service,
    queryBuilder,
    scheduleRepository,
    scheduleStore,
    linkStore,
    routeStore,
    manager,
    transaction,
    dataSource,
  };
}

describe('HorariosService', () => {
  const createDto = {
    name: 'Mañana',
    microrouteId: ROUTE_ID,
    startTime: '06:00',
    endTime: '10:00',
    daysOfWeek: [5, 1, 3],
  };

  it('lists schedules with optional filters and parses PostgreSQL day arrays', async () => {
    const harness = createHarness();

    await expect(
      harness.service.listar({
        microrouteId: ROUTE_ID,
        dayOfWeek: 3,
        q: 'centro',
      }),
    ).resolves.toEqual([
      {
        id: 'schedule-1',
        name: 'Mañana',
        microrouteId: ROUTE_ID,
        microrouteName: 'Ruta Centro',
        startTime: '06:00:00',
        endTime: '10:00:00',
        daysOfWeek: [1, 3, 5],
        days: [
          { dayOfWeek: 1, microrouteScheduleId: 'link-1' },
          { dayOfWeek: 3, microrouteScheduleId: 'link-3' },
          { dayOfWeek: 5, microrouteScheduleId: 'link-5' },
        ],
        dayAssociations: [
          { dayOfWeek: 1, microrouteScheduleId: 'link-1' },
          { dayOfWeek: 3, microrouteScheduleId: 'link-3' },
          { dayOfWeek: 5, microrouteScheduleId: 'link-5' },
        ],
        isActive: true,
      },
    ]);
    expect(harness.queryBuilder.andWhere).toHaveBeenCalledTimes(2);
    expect(harness.queryBuilder.having).toHaveBeenCalled();
  });

  it('creates a schedule and its microroute links transactionally', async () => {
    const harness = createHarness();

    await expect(
      harness.service.crear(createDto, ACTOR_ID, REQUEST_IP),
    ).resolves.toMatchObject({
      id: 'schedule-2',
      microrouteId: ROUTE_ID,
      daysOfWeek: [1, 3, 5],
      days: [
        { dayOfWeek: 1, microrouteScheduleId: 'link-1' },
        { dayOfWeek: 3, microrouteScheduleId: 'link-3' },
        { dayOfWeek: 5, microrouteScheduleId: 'link-5' },
      ],
      dayAssociations: [
        { dayOfWeek: 1, microrouteScheduleId: 'link-1' },
        { dayOfWeek: 3, microrouteScheduleId: 'link-3' },
        { dayOfWeek: 5, microrouteScheduleId: 'link-5' },
      ],

      isActive: true,
    });

    expect(harness.transaction).toHaveBeenCalledTimes(1);
    expect(harness.manager.query).toHaveBeenCalledTimes(3);
    expect(harness.linkStore.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ dayOfWeek: 1 }),
        expect.objectContaining({ dayOfWeek: 3 }),
        expect.objectContaining({ dayOfWeek: 5 }),
      ]),
    );
  });

  it('rejects invalid time ranges and inactive or missing microroutes', async () => {
    const harness = createHarness();
    await expect(
      harness.service.crear(
        { ...createDto, startTime: '10:00', endTime: '10:00' },
        ACTOR_ID,
        REQUEST_IP,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(harness.transaction).not.toHaveBeenCalled();

    harness.routeStore.findOneBy.mockResolvedValueOnce(null);
    await expect(
      harness.service.crear(createDto, ACTOR_ID, REQUEST_IP),
    ).rejects.toBeInstanceOf(NotFoundException);

    harness.routeStore.findOneBy.mockResolvedValueOnce({
      id: ROUTE_ID,
      nombre: 'Ruta Centro',
      activo: false,
    });
    await expect(
      harness.service.crear(createDto, ACTOR_ID, REQUEST_IP),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('maps database uniqueness errors to a conflict', async () => {
    const harness = createHarness();
    jest
      .spyOn(harness.dataSource, 'transaction')
      .mockRejectedValueOnce(
        new QueryFailedError('insert', [], { code: '23505' }),
      );

    await expect(
      harness.service.crear(createDto, ACTOR_ID, REQUEST_IP),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('soft-deactivates a schedule and preserves its association rows', async () => {
    const harness = createHarness();
    await harness.service.actualizar('schedule-1', { isActive: false }, ACTOR_ID, REQUEST_IP);

    expect(harness.scheduleStore.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'schedule-1', isActive: false }),
    );
    expect(harness.linkStore.save).not.toHaveBeenCalled();
  });

  it('validates update payload, schedule existence, time range and locked schedule', async () => {
    const harness = createHarness();
    await expect(harness.service.actualizar('schedule-1', {}, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(BadRequestException);

    harness.scheduleRepository.findOneBy.mockResolvedValueOnce(null);
    await expect(harness.service.actualizar('missing', { name: 'Nuevo' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(NotFoundException);

    await expect(harness.service.actualizar('schedule-1', { endTime: '05:00' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(harness.transaction).not.toHaveBeenCalled();

    harness.scheduleStore.findOne.mockResolvedValueOnce(null);
    await expect(harness.service.actualizar('schedule-1', { name: 'Nuevo' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects schedules without links, empty days, missing routes and inactive target routes', async () => {
    const harness = createHarness();
    harness.linkStore.find.mockResolvedValueOnce([]);
    await expect(harness.service.actualizar('schedule-1', { name: 'Nuevo' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(ConflictException);

    await expect(harness.service.actualizar('schedule-1', { daysOfWeek: [] }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(BadRequestException);

    harness.linkStore.find.mockResolvedValueOnce([
      { id: 'link-old', dayOfWeek: 1, isActive: false, schedule: { id: 'schedule-1' }, microroute: { id: ROUTE_ID } },
    ]);
    await expect(harness.service.actualizar('schedule-1', { isActive: true }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(BadRequestException);

    harness.routeStore.findOneBy.mockResolvedValueOnce(null);
    await expect(harness.service.actualizar('schedule-1', { name: 'Nuevo' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(NotFoundException);

    harness.routeStore.findOneBy.mockResolvedValueOnce({ id: ROUTE_ID, nombre: 'Ruta Centro', activo: false });
    await expect(harness.service.actualizar('schedule-1', { microrouteId: ROUTE_ID }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it.each([
    {
      label: 'creates a new association',
      links: [
        {
          id: 'link-current',
          dayOfWeek: 1,
          isActive: true,
          schedule: { id: 'schedule-1' },
          microroute: { id: ROUTE_ID },
        },
      ],
    },
    {
      label: 'reactivates an existing association',
      links: [
        {
          id: 'link-current',
          dayOfWeek: 1,
          isActive: true,
          schedule: { id: 'schedule-1' },
          microroute: { id: ROUTE_ID },
        },
        {
          id: 'link-reactivate',
          dayOfWeek: 2,
          isActive: false,
          schedule: { id: 'schedule-1' },
          microroute: { id: ROUTE_ID },
        },
      ],
    },
  ])('rejects when editing days $label for an inactive microroute', async ({ links }) => {
    const inactiveRoute = {
      id: ROUTE_ID,
      nombre: 'Ruta Centro',
      activo: false,
    } as Microruta;
    const harness = createHarness(inactiveRoute);
    harness.linkStore.find.mockResolvedValueOnce(links);

    await expect(
      harness.service.actualizar('schedule-1', { daysOfWeek: [1, 2] }, ACTOR_ID, REQUEST_IP),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(harness.scheduleStore.save).not.toHaveBeenCalled();
    expect(harness.linkStore.save).not.toHaveBeenCalled();
  });

  it('allows editing schedule details when its days stay unchanged on an inactive microroute', async () => {
    const inactiveRoute = {
      id: ROUTE_ID,
      nombre: 'Ruta Centro',
      activo: false,
    } as Microruta;
    const harness = createHarness(inactiveRoute);

    await expect(
      harness.service.actualizar(
        'schedule-1',
        { name: 'Turno actualizado', startTime: '07:00', endTime: '11:00', daysOfWeek: [1] },
        ACTOR_ID,
        REQUEST_IP,
      ),
    ).resolves.toMatchObject({ id: 'schedule-1' });

    expect(harness.scheduleStore.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Turno actualizado',
        startTime: '07:00:00',
        endTime: '11:00:00',
      }),
    );
    expect(harness.linkStore.save).not.toHaveBeenCalled();
  });

  it('moves active links to the selected microroute and days while preserving existing link IDs', async () => {
    const harness = createHarness();
    const links = [
      { id: 'link-current', dayOfWeek: 1, isActive: true, schedule: { id: 'schedule-1' }, microroute: { id: ROUTE_ID } },
      { id: 'link-reactivate', dayOfWeek: 3, isActive: false, schedule: { id: 'schedule-1' }, microroute: { id: 'route-2' } },
      { id: 'link-disable', dayOfWeek: 5, isActive: true, schedule: { id: 'schedule-1' }, microroute: { id: ROUTE_ID } },
    ];
    harness.linkStore.find.mockResolvedValueOnce(links);
    harness.routeStore.findOneBy.mockResolvedValueOnce({ id: 'route-2', nombre: 'Ruta Sur', activo: true });

    await harness.service.actualizar('schedule-1', {
      name: 'Turno modificado',
      startTime: '07:00',
      endTime: '11:00',
      microrouteId: 'route-2',
      daysOfWeek: [3, 7],
    }, ACTOR_ID, REQUEST_IP);

    expect(harness.scheduleStore.save).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Turno modificado', startTime: '07:00:00', endTime: '11:00:00', isActive: true,
    }));
    expect(harness.linkStore.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'link-current', isActive: false }));
    expect(harness.linkStore.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'link-reactivate', isActive: true }));
    expect(harness.linkStore.save).toHaveBeenCalledWith(expect.objectContaining({
      schedule: { id: 'schedule-1' }, microroute: { id: 'route-2' }, dayOfWeek: 7, isActive: true,
    }));
  });

  it('returns the updated schedule fallback when it is absent from the list query', async () => {
    const harness = createHarness();
    harness.queryBuilder.getRawMany.mockResolvedValueOnce([]);
    const result = await harness.service.actualizar('schedule-1', { name: 'Editado' }, ACTOR_ID, REQUEST_IP);
    expect(result).toMatchObject({ id: 'schedule-1', name: 'Editado', startTime: '06:00:00', endTime: '10:00:00' });
  });

  it('maps update foreign-key and time constraint errors', async () => {
    const foreignKeyHarness = createHarness();
    jest.spyOn(foreignKeyHarness.dataSource, 'transaction').mockRejectedValueOnce(
      new QueryFailedError('update', [], { code: '23503' }),
    );
    await expect(foreignKeyHarness.service.actualizar('schedule-1', { name: 'Editado' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(NotFoundException);

    const timeHarness = createHarness();
    jest.spyOn(timeHarness.dataSource, 'transaction').mockRejectedValueOnce(
      new QueryFailedError('update', [], { code: '23514', constraint: 'ck_schedule_time_range' }),
    );
    await expect(timeHarness.service.actualizar('schedule-1', { name: 'Editado' }, ACTOR_ID, REQUEST_IP))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
