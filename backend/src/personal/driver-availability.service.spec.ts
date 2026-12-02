import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  DriverAvailabilityQueryDto,
  ReplaceDriverAvailabilityDto,
} from './dto/driver-availability.dto';
import { DriverAvailabilityService } from './driver-availability.service';
import { DriverAvailability } from './entities/driver-availability.entity';
import { Driver } from './entities/driver.entity';

const DRIVER_ID = '11111111-2222-4333-8444-555555555555';
const query: DriverAvailabilityQueryDto = {
  from: '2026-12-15T08:00:00Z',
  to: '2026-12-15T12:00:00Z',
};

function crearServicio(existing: DriverAvailability[] = []) {
  const manager = {
    findOne: jest.fn().mockResolvedValue({ id: DRIVER_ID }),
    find: jest.fn().mockResolvedValue(existing),
    remove: jest.fn().mockResolvedValue(existing),
    create: jest.fn(
      (_entity: unknown, windows: Partial<DriverAvailability>[]) =>
        windows.map((window) => ({ ...window })),
    ),
    save: jest.fn(
      async (_entity: unknown, windows: Partial<DriverAvailability>[]) =>
        windows,
    ),
  };
  const dataSource = {
    transaction: jest.fn(
      (callback: (entityManager: EntityManager) => Promise<unknown>) =>
        callback(manager as unknown as EntityManager),
    ),
  };
  const driverRepository = { exists: jest.fn().mockResolvedValue(true) };
  const availabilityRepository = {
    find: jest.fn().mockResolvedValue(existing),
  };
  const service = new DriverAvailabilityService(
    dataSource as unknown as DataSource,
    driverRepository as unknown as Repository<Driver>,
    availabilityRepository as unknown as Repository<DriverAvailability>,
  );
  return {
    service,
    manager,
    dataSource,
    driverRepository,
    availabilityRepository,
  };
}

describe('DriverAvailabilityService', () => {
  it('reemplaza solo el rango solicitado y conserva los tramos externos', async () => {
    const existing = Object.assign(new DriverAvailability(), {
      id: 'window-1',
      driverId: DRIVER_ID,
      startAt: new Date('2026-12-15T05:00:00Z'),
      endAt: new Date('2026-12-15T15:00:00Z'),
      isAvailable: true,
    });
    const { service, manager } = crearServicio([existing]);
    const dto: ReplaceDriverAvailabilityDto = {
      driverId: DRIVER_ID,
      windows: [
        {
          startAt: '2026-12-15T08:00:00Z',
          endAt: '2026-12-15T11:00:00Z',
          isAvailable: false,
        },
      ],
    };

    const result = await service.replace(DRIVER_ID, query, dto);

    expect(manager.remove).toHaveBeenCalledWith(DriverAvailability, [existing]);
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(result.windows).toEqual([
      {
        startAt: '2026-12-15T05:00:00.000Z',
        endAt: '2026-12-15T08:00:00.000Z',
        isAvailable: true,
      },
      {
        startAt: '2026-12-15T08:00:00.000Z',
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

  it('rechaza ventanas de entrada solapadas antes de abrir transacción', async () => {
    const { service, dataSource } = crearServicio();
    const dto: ReplaceDriverAvailabilityDto = {
      driverId: DRIVER_ID,
      windows: [
        {
          startAt: '2026-12-15T08:00:00Z',
          endAt: '2026-12-15T10:00:00Z',
          isAvailable: true,
        },
        {
          startAt: '2026-12-15T09:00:00Z',
          endAt: '2026-12-15T11:00:00Z',
          isAvailable: false,
        },
      ],
    };

    await expect(service.replace(DRIVER_ID, query, dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('traduce una colisión de exclusión de PostgreSQL a 409', async () => {
    const { service, manager } = crearServicio();
    manager.save.mockRejectedValue({ driverError: { code: '23P01' } });
    const dto: ReplaceDriverAvailabilityDto = {
      driverId: DRIVER_ID,
      windows: [
        {
          startAt: '2026-12-15T08:00:00Z',
          endAt: '2026-12-15T11:00:00Z',
          isAvailable: true,
        },
      ],
    };

    await expect(service.replace(DRIVER_ID, query, dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
