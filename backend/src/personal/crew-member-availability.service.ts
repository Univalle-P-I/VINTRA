import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, MoreThan, Repository } from 'typeorm';
import { createApiValidationException } from '../common/exceptions/api-validation.exception';
import {
  CrewMemberAvailabilityQueryDto,
  ReplaceCrewMemberAvailabilityDto,
} from './dto/crew-member-availability.dto';
import { CrewMemberAvailability } from './entities/crew-member-availability.entity';
import { CrewMember } from './entities/crew-member.entity';
import { parseIsoDateTime } from './validators/is-iso-date-time-with-zone';

interface AvailabilityWindow {
  startAt: Date;
  endAt: Date;
  isAvailable: boolean;
}

function isOverlapConstraint(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const directCode = (error as { code?: unknown }).code;
  const driverCode = (error as { driverError?: { code?: unknown } }).driverError
    ?.code;
  return directCode === '23P01' || driverCode === '23P01';
}

function respond(crewMemberId: string, windows: AvailabilityWindow[]) {
  return {
    crewMemberId,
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
export class CrewMemberAvailabilityService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(CrewMember)
    private readonly crewMemberRepository: Repository<CrewMember>,
    @InjectRepository(CrewMemberAvailability)
    private readonly availabilityRepository: Repository<CrewMemberAvailability>,
  ) {}

  async get(
    crewMemberId: string,
    query: CrewMemberAvailabilityQueryDto,
  ): Promise<ReturnType<typeof respond>> {
    const { from, to } = this.parseRange(query);
    const exists = await this.crewMemberRepository.exists({
      where: { id: crewMemberId },
    });
    if (!exists) {
      throw new NotFoundException('El integrante de cuadrilla no existe.');
    }

    const windows = await this.availabilityRepository.find({
      where: {
        crewMemberId,
        startAt: LessThan(to),
        endAt: MoreThan(from),
      },
      order: { startAt: 'ASC' },
    });
    return respond(crewMemberId, windows);
  }

  async replace(
    crewMemberId: string,
    query: CrewMemberAvailabilityQueryDto,
    dto: ReplaceCrewMemberAvailabilityDto,
  ): Promise<ReturnType<typeof respond>> {
    const { from, to } = this.parseRange(query);
    if (dto.crewMemberId.toLowerCase() !== crewMemberId.toLowerCase()) {
      throw createApiValidationException([
        {
          field: 'crewMemberId',
          reason: 'Debe coincidir con el integrante indicado en la ruta.',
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
            reason:
              'Las ventanas del mismo integrante no pueden solaparse.',
          },
        ]);
      }
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        const crewMember = await manager.findOne(CrewMember, {
          where: { id: crewMemberId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!crewMember) {
          throw new NotFoundException(
            'El integrante de cuadrilla no existe.',
          );
        }

        const replaced = await manager.find(CrewMemberAvailability, {
          where: {
            crewMemberId,
            startAt: LessThan(to),
            endAt: MoreThan(from),
          },
          order: { startAt: 'ASC' },
        });
        const preserved: AvailabilityWindow[] = [];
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
          await manager.remove(CrewMemberAvailability, replaced);
        }

        const windows = [...preserved, ...requested];
        if (windows.length > 0) {
          const entities = manager.create(
            CrewMemberAvailability,
            windows.map((window) => ({ crewMemberId, ...window })),
          );
          await manager.save(CrewMemberAvailability, entities);
        }
        return respond(crewMemberId, windows);
      });
    } catch (error) {
      if (isOverlapConstraint(error)) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          message: 'Las ventanas de disponibilidad se solapan.',
          details: [
            {
              field: 'windows',
              reason:
                'Las ventanas del mismo integrante no pueden solaparse.',
            },
          ],
        });
      }
      throw error;
    }
  }

  private parseRange(query: CrewMemberAvailabilityQueryDto) {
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
