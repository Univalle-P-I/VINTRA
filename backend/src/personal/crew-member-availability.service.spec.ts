import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  CrewMemberAvailabilityQueryDto,
  ReplaceCrewMemberAvailabilityDto,
} from './dto/crew-member-availability.dto';
import { CrewMemberAvailabilityService } from './crew-member-availability.service';
import { CrewMemberAvailability } from './entities/crew-member-availability.entity';
import { CrewMember } from './entities/crew-member.entity';

const CREW_MEMBER_ID = '11111111-2222-4333-8444-555555555555';
const query: CrewMemberAvailabilityQueryDto = {
  from: '2026-12-15T08:00:00Z',
  to: '2026-12-15T12:00:00Z',
};

function crearServicio(existing: CrewMemberAvailability[] = []) {
  const manager = {
    findOne: jest.fn().mockResolvedValue({ id: CREW_MEMBER_ID }),
    find: jest.fn().mockResolvedValue(existing),
    remove: jest.fn().mockResolvedValue(existing),
    create: jest.fn(
      (_entity: unknown, windows: Partial<CrewMemberAvailability>[]) =>
        windows.map((window) => ({ ...window })),
    ),
    save: jest.fn(
      async (_entity: unknown, windows: Partial<CrewMemberAvailability>[]) =>
        windows,
    ),
  };
  const dataSource = {
    transaction: jest.fn(
      (callback: (entityManager: EntityManager) => Promise<unknown>) =>
        callback(manager as unknown as EntityManager),
    ),
  };
  const crewMemberRepository = { exists: jest.fn().mockResolvedValue(true) };
  const availabilityRepository = {
    find: jest.fn().mockResolvedValue(existing),
  };
  const service = new CrewMemberAvailabilityService(
    dataSource as unknown as DataSource,
    crewMemberRepository as unknown as Repository<CrewMember>,
    availabilityRepository as unknown as Repository<CrewMemberAvailability>,
  );
  return {
    service,
    manager,
    dataSource,
    crewMemberRepository,
    availabilityRepository,
  };
}

function ventana(
  startAt: string,
  endAt: string,
  isAvailable = true,
): CrewMemberAvailability {
  return Object.assign(new CrewMemberAvailability(), {
    id: `${startAt}-${endAt}`,
    crewMemberId: CREW_MEMBER_ID,
    startAt: new Date(startAt),
    endAt: new Date(endAt),
    isAvailable,
  });
}

function dto(
  windows: ReplaceCrewMemberAvailabilityDto['windows'],
): ReplaceCrewMemberAvailabilityDto {
  return { crewMemberId: CREW_MEMBER_ID, windows };
}

describe('CrewMemberAvailabilityService', () => {
  it('lista ventanas solapadas y las devuelve ordenadas', async () => {
    const later = ventana('2026-12-15T10:00:00Z', '2026-12-15T11:00:00Z');
    const earlier = ventana('2026-12-15T08:30:00Z', '2026-12-15T09:30:00Z', false);
    const { service, crewMemberRepository, availabilityRepository } =
      crearServicio([later, earlier]);

    await expect(service.get(CREW_MEMBER_ID, query)).resolves.toEqual({
      crewMemberId: CREW_MEMBER_ID,
      windows: [
        {
          startAt: '2026-12-15T08:30:00.000Z',
          endAt: '2026-12-15T09:30:00.000Z',
          isAvailable: false,
        },
        {
          startAt: '2026-12-15T10:00:00.000Z',
          endAt: '2026-12-15T11:00:00.000Z',
          isAvailable: true,
        },
      ],
    });
    expect(crewMemberRepository.exists).toHaveBeenCalledWith({
      where: { id: CREW_MEMBER_ID },
    });
    expect(availabilityRepository.find).toHaveBeenCalledTimes(1);
  });

  it('responde 404 si el integrante no existe al consultar', async () => {
    const { service, crewMemberRepository, availabilityRepository } =
      crearServicio();
    crewMemberRepository.exists.mockResolvedValue(false);

    await expect(service.get(CREW_MEMBER_ID, query)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(availabilityRepository.find).not.toHaveBeenCalled();
  });

  it('reemplaza el rango solicitado y conserva los tramos externos', async () => {
    const existing = ventana('2026-12-15T05:00:00Z', '2026-12-15T15:00:00Z');
    const { service, manager } = crearServicio([existing]);

    const result = await service.replace(
      CREW_MEMBER_ID,
      query,
      dto([
        {
          startAt: '2026-12-15T09:00:00Z',
          endAt: '2026-12-15T11:00:00Z',
          isAvailable: false,
        },
      ]),
    );

    expect(manager.remove).toHaveBeenCalledWith(CrewMemberAvailability, [
      existing,
    ]);
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(result.windows).toEqual([
      {
        startAt: '2026-12-15T05:00:00.000Z',
        endAt: '2026-12-15T08:00:00.000Z',
        isAvailable: true,
      },
      {
        startAt: '2026-12-15T09:00:00.000Z',
        endAt: '2026-12-15T11:00:00.000Z',
        isAvailable: false,
      },
      {
        startAt: '2026-12-15T12:00:00.000Z',
        endAt: '2026-12-15T15:00:00.000Z',
        isAvailable: true,
      },
    ]);
  });

  it('permite borrar el rango sin insertar ventanas nuevas', async () => {
    const existing = ventana('2026-12-15T09:00:00Z', '2026-12-15T10:00:00Z');
    const { service, manager } = crearServicio([existing]);

    await expect(
      service.replace(CREW_MEMBER_ID, query, dto([])),
    ).resolves.toEqual({
      crewMemberId: CREW_MEMBER_ID,
      windows: [],
    });
    expect(manager.remove).toHaveBeenCalledWith(CrewMemberAvailability, [
      existing,
    ]);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rechaza que el integrante del cuerpo no coincida con la ruta', async () => {
    const { service, dataSource } = crearServicio();

    await expect(
      service.replace(
        CREW_MEMBER_ID,
        query,
        { ...dto([]), crewMemberId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee' },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['rango de consulta invertido', { ...query, from: query.to }],
    [
      'fecha de inicio sin zona horaria',
      { ...query, from: '2026-12-15T08:00:00' },
    ],
  ] as const)('rechaza un %s antes de abrir transacción', async (_case, badQuery) => {
    const { service, dataSource } = crearServicio();

    await expect(
      service.replace(CREW_MEMBER_ID, badQuery, dto([])),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it.each([
    [
      'ventana fuera del rango consultado',
      [{ startAt: '2026-12-15T07:00:00Z', endAt: '2026-12-15T09:00:00Z', isAvailable: true }],
    ],
    [
      'ventana sin duración positiva',
      [{ startAt: '2026-12-15T09:00:00Z', endAt: '2026-12-15T09:00:00Z', isAvailable: true }],
    ],
    [
      'fecha de ventana inválida',
      [{ startAt: 'mañana', endAt: '2026-12-15T10:00:00Z', isAvailable: true }],
    ],
  ] as const)('rechaza una %s', async (_case, windows) => {
    const { service, dataSource } = crearServicio();

    await expect(
      service.replace(CREW_MEMBER_ID, query, dto([...windows])),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rechaza ventanas solicitadas que se solapan', async () => {
    const { service, dataSource } = crearServicio();

    await expect(
      service.replace(
        CREW_MEMBER_ID,
        query,
        dto([
          {
            startAt: '2026-12-15T08:30:00Z',
            endAt: '2026-12-15T10:00:00Z',
            isAvailable: true,
          },
          {
            startAt: '2026-12-15T09:30:00Z',
            endAt: '2026-12-15T11:00:00Z',
            isAvailable: false,
          },
        ]),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('responde 404 si el integrante deja de existir al guardar', async () => {
    const { service, manager } = crearServicio();
    manager.findOne.mockResolvedValue(null);

    await expect(
      service.replace(
        CREW_MEMBER_ID,
        query,
        dto([
          {
            startAt: '2026-12-15T09:00:00Z',
            endAt: '2026-12-15T10:00:00Z',
            isAvailable: true,
          },
        ]),
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: '23P01' }],
    [{ driverError: { code: '23P01' } }],
  ])('traduce un solapamiento de PostgreSQL a 409', async (databaseError) => {
    const { service, manager } = crearServicio();
    manager.save.mockRejectedValue(databaseError);

    await expect(
      service.replace(
        CREW_MEMBER_ID,
        query,
        dto([
          {
            startAt: '2026-12-15T09:00:00Z',
            endAt: '2026-12-15T10:00:00Z',
            isAvailable: true,
          },
        ]),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('propaga errores inesperados de persistencia', async () => {
    const { service, manager } = crearServicio();
    manager.save.mockRejectedValue(new Error('fallo de base de datos'));

    await expect(
      service.replace(
        CREW_MEMBER_ID,
        query,
        dto([
          {
            startAt: '2026-12-15T09:00:00Z',
            endAt: '2026-12-15T10:00:00Z',
            isAvailable: true,
          },
        ]),
      ),
    ).rejects.toThrow('fallo de base de datos');
  });
});
