import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, MoreThan, Repository } from 'typeorm';
import { createApiValidationException } from '../common/exceptions/api-validation.exception';
import {
  DriverAvailabilityQueryDto,
  ReplaceDriverAvailabilityDto,
} from './dto/driver-availability.dto';
import { DriverAvailability } from './entities/driver-availability.entity';
import { Driver } from './entities/driver.entity';
import { parseIsoDateTime } from './validators/is-iso-date-time-with-zone';

interface Ventana {
  startAt: Date;
  endAt: Date;
  isAvailable: boolean;
}

function esSolapamientoDeVentanas(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const directCode = (error as { code?: unknown }).code;
  const driverCode = (error as { driverError?: { code?: unknown } }).driverError
    ?.code;
  return directCode === '23P01' || driverCode === '23P01';
}

function responder(driverId: string, windows: Ventana[]) {
  return {
    driverId,
    windows: windows
      .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
      .map((window) => ({
        startAt: window.startAt.toISOString(),
        endAt: window.endAt.toISOString(),
        isAvailable: window.isAvailable,
      })),
  };
}

@Injectable()
export class DriverAvailabilityService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Driver)
    private readonly driverRepository: Repository<Driver>,
    @InjectRepository(DriverAvailability)
    private readonly availabilityRepository: Repository<DriverAvailability>,
  ) {}

  async get(
    driverId: string,
    query: DriverAvailabilityQueryDto,
  ): Promise<ReturnType<typeof responder>> {
    const { from, to } = this.parseRange(query);
    const exists = await this.driverRepository.exists({
      where: { id: driverId },
    });
    if (!exists) {
      throw new NotFoundException('El conductor no existe.');
    }

    const windows = await this.availabilityRepository.find({
      where: {
        driverId,
        startAt: LessThan(to),
        endAt: MoreThan(from),
      },
      order: { startAt: 'ASC' },
    });
    return responder(driverId, windows);
  }

  async replace(
    driverId: string,
    query: DriverAvailabilityQueryDto,
    dto: ReplaceDriverAvailabilityDto,
  ): Promise<ReturnType<typeof responder>> {
    const { from, to } = this.parseRange(query);
    if (dto.driverId.toLowerCase() !== driverId.toLowerCase()) {
      throw createApiValidationException([
        {
          field: 'driverId',
          reason: 'Debe coincidir con el conductor indicado en la ruta.',
        },
      ]);
    }

    const requested = dto.windows.map((window, index) => {
      const startAt = parseIsoDateTime(
        window.startAt,
        `windows.${index}.startAt`,
      );
      const endAt = parseIsoDateTime(window.endAt, `windows.${index}.endAt`);
      if (startAt >= endAt || startAt < from || endAt > to) {
        throw createApiValidationException([
          {
            field: `windows.${index}`,
            reason:
              'La ventana debe tener duración positiva y quedar dentro del rango from-to.',
          },
        ]);
      }
      return { startAt, endAt, isAvailable: window.isAvailable };
    });
    requested.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
    for (let index = 1; index < requested.length; index += 1) {
      if (requested[index].startAt < requested[index - 1].endAt) {
        throw createApiValidationException([
          {
            field: 'windows',
            reason: 'Las ventanas del mismo conductor no pueden solaparse.',
          },
        ]);
      }
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const driver = await manager.findOne(Driver, {
          where: { id: driverId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!driver) {
          throw new NotFoundException('El conductor no existe.');
        }

        const replaced = await manager.find(DriverAvailability, {
          where: {
            driverId,
            startAt: LessThan(to),
            endAt: MoreThan(from),
          },
          order: { startAt: 'ASC' },
        });
        const preserved: Ventana[] = [];
        for (const current of replaced) {
          if (current.startAt < from) {
            preserved.push({
              startAt: current.startAt,
              endAt: from,
              isAvailable: current.isAvailable,
            });
          }
          if (current.endAt > to) {
            preserved.push({
              startAt: to,
              endAt: current.endAt,
              isAvailable: current.isAvailable,
            });
          }
        }

        if (replaced.length > 0) {
          await manager.remove(DriverAvailability, replaced);
        }

        const windows = [...preserved, ...requested];
        if (windows.length > 0) {
          const entities = manager.create(
            DriverAvailability,
            windows.map((window) => ({ driverId, ...window })),
          );
          await manager.save(DriverAvailability, entities);
        }
        return responder(driverId, windows);
      });
    } catch (error) {
      if (esSolapamientoDeVentanas(error)) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: 'Las ventanas de disponibilidad se solapan.',
          details: [
            {
              field: 'windows',
              reason: 'Las ventanas del mismo conductor no pueden solaparse.',
            },
          ],
        });
      }
      throw error;
    }
  }

  private parseRange(query: DriverAvailabilityQueryDto) {
    const from = parseIsoDateTime(query.from, 'from');
    const to = parseIsoDateTime(query.to, 'to');
    if (from >= to) {
      throw createApiValidationException([
        { field: 'to', reason: 'Debe ser posterior a from.' },
      ]);
    }
    return { from, to };
  }
}
