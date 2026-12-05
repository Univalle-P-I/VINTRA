import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { createApiValidationException } from '../common/exceptions/api-validation.exception';
import type { AvailabilityRangeQueryDto } from './dto/availability-range-query.dto';
import type { AvailabilityWindowDto } from './dto/availability-window.dto';
import type { ReplaceCrewMemberAvailabilityDto } from './dto/replace-crew-member-availability.dto';
import type { ReplaceDriverAvailabilityDto } from './dto/replace-driver-availability.dto';
import { CrewMember } from './entities/crew-member.entity';
import { Driver } from './entities/driver.entity';
import { StaffAvailability } from './entities/staff-availability.entity';
import {
  findUnavailableCrewMember,
  hasAvailableWindowCovering,
  normalizeAvailabilityWindows,
  replaceAvailabilityRange,
} from './domain/availability.rules';
import { parseIsoDateTime } from './validators/is-iso-date-time-with-zone';

type AvailabilitySubject =
  | { kind: 'driver'; id: string }
  | { kind: 'crewMember'; id: string };

type AvailabilityOwner =
  | { driverId: string }
  | { crewMemberId: string };

@Injectable()
export class StaffAvailabilityService {
  constructor(
    @InjectRepository(Driver)
    private readonly driverRepository: Repository<Driver>,
    @InjectRepository(CrewMember)
    private readonly crewMemberRepository: Repository<CrewMember>,
    @InjectRepository(StaffAvailability)
    private readonly availabilityRepository: Repository<StaffAvailability>,
  ) {}

  getDriver(driverId: string, query: AvailabilityRangeQueryDto) {
    return this.get({ kind: 'driver', id: driverId }, query);
  }

  getCrewMember(crewMemberId: string, query: AvailabilityRangeQueryDto) {
    return this.get({ kind: 'crewMember', id: crewMemberId }, query);
  }

  replaceDriver(
    driverId: string,
    query: AvailabilityRangeQueryDto,
    dto: ReplaceDriverAvailabilityDto,
    actorId: string,
    requestIp: string,
  ) {
    return this.replace(
      { kind: 'driver', id: driverId },
      dto.driverId,
      dto.windows,
      query,
      actorId,
      requestIp,
    );
  }

  replaceCrewMember(
    crewMemberId: string,
    query: AvailabilityRangeQueryDto,
    dto: ReplaceCrewMemberAvailabilityDto,
    actorId: string,
    requestIp: string,
  ) {
    return this.replace(
      { kind: 'crewMember', id: crewMemberId },
      dto.crewMemberId,
      dto.windows,
      query,
      actorId,
      requestIp,
    );
  }

  async assertAssignmentAvailable(
    manager: EntityManager,
    driverId: string,
    crewId: string | null,
    startAt: Date,
    endAt: Date,
  ): Promise<void> {
    const driverWindows = await this.findWindows(
      manager,
      { kind: 'driver', id: driverId },
      startAt,
      endAt,
    );
    if (!hasAvailableWindowCovering(driverWindows, startAt, endAt)) {
      throw new ConflictException({
        details: [
          {
            field: 'driverId',
            reason:
              'El conductor no tiene una ventana disponible que cubra toda la asignación.',
          },
        ],
      });
    }

    if (!crewId) {
      return;
    }

    const members = await manager.getRepository(CrewMember).find({
      where: { crewId, isActive: true },
      select: { id: true },
      order: { id: 'ASC' },
    });
    if (members.length === 0) {
      return;
    }

    const memberIds = members.map(({ id }) => id);
    const memberWindows = await manager
      .getRepository(StaffAvailability)
      .find({
        where: {
          crewMemberId: In(memberIds),
          startAt: LessThan(endAt),
          endAt: MoreThan(startAt),
        },
      });
    const unavailableMemberId = findUnavailableCrewMember(
      memberIds,
      memberWindows,
      startAt,
      endAt,
    );
    if (unavailableMemberId) {
      throw new ConflictException({
        details: [
          {
            field: 'crewMemberId',
            reason:
              'Todos los integrantes activos de la cuadrilla deben tener una ventana disponible que cubra toda la asignación.',
          },
        ],
      });
    }
  }

  private async get(
    subject: AvailabilitySubject,
    query: AvailabilityRangeQueryDto,
  ) {
    const { from, to } = this.parseRange(query.from, query.to);
    await this.ensureSubjectExists(subject);
    const windows = await this.availabilityRepository.find({
      where: {
        ...this.ownerWhere(subject),
        startAt: LessThan(to),
        endAt: MoreThan(from),
      },
      order: { startAt: 'ASC', endAt: 'ASC', id: 'ASC' },
    });

    return {
      ...this.subjectResponseId(subject),
      windows: windows.map((window) => this.toResponseWindow(window)),
    };
  }

  private async replace(
    subject: AvailabilitySubject,
    bodySubjectId: string,
    inputWindows: AvailabilityWindowDto[],
    query: AvailabilityRangeQueryDto,
    actorId: string,
    requestIp: string,
  ) {
    const bodyField =
      subject.kind === 'driver' ? 'driverId' : 'crewMemberId';
    if (bodySubjectId !== subject.id) {
      throw createApiValidationException(
        [
          {
            field: bodyField,
            reason: `Debe coincidir con ${bodyField} de la ruta.`,
          },
        ],
        'El personal del cuerpo no coincide con la ruta.',
      );
    }

    const { from, to } = this.parseRange(query.from, query.to);
    const windows = normalizeAvailabilityWindows(
      inputWindows.map((window) => ({
        startAt: parseIsoDateTime(window.startAt, 'startAt'),
        endAt: parseIsoDateTime(window.endAt, 'endAt'),
        isAvailable: window.isAvailable,
      })),
      from,
      to,
    );

    return this.availabilityRepository.manager.transaction(
      async (manager) => {
        await this.setAuditContext(manager, actorId, requestIp);
        await this.lockSubject(manager, subject);

        const repository = manager.getRepository(StaffAvailability);
        const owner = this.ownerWhere(subject);
        const existing = await repository.find({
          where: {
            ...owner,
            startAt: LessThan(to),
            endAt: MoreThan(from),
          },
          order: { startAt: 'ASC', endAt: 'ASC', id: 'ASC' },
        });
        if (existing.length > 0) {
          await repository.delete(existing.map((window) => window.id));
        }

        const replacement = replaceAvailabilityRange(
          existing,
          windows,
          from,
          to,
        ).map((window) => ({ ...owner, ...window }));
        if (replacement.length > 0) {
          await repository.insert(replacement);
        }

        const saved = await repository.find({
          where: {
            ...owner,
            startAt: LessThanOrEqual(to),
            endAt: MoreThanOrEqual(from),
          },
          order: { startAt: 'ASC', endAt: 'ASC', id: 'ASC' },
        });
        return {
          ...this.subjectResponseId(subject),
          windows: saved.map((window) => this.toResponseWindow(window)),
        };
      },
    );
  }

  private async findWindows(
    manager: EntityManager,
    subject: AvailabilitySubject,
    startAt: Date,
    endAt: Date,
  ): Promise<StaffAvailability[]> {
    return manager.getRepository(StaffAvailability).find({
      where: {
        ...this.ownerWhere(subject),
        startAt: LessThan(endAt),
        endAt: MoreThan(startAt),
      },
    });
  }

  private ownerWhere(subject: AvailabilitySubject): AvailabilityOwner {
    return subject.kind === 'driver'
      ? { driverId: subject.id }
      : { crewMemberId: subject.id };
  }

  private subjectResponseId(subject: AvailabilitySubject) {
    return subject.kind === 'driver'
      ? { driverId: subject.id }
      : { crewMemberId: subject.id };
  }

  private async ensureSubjectExists(
    subject: AvailabilitySubject,
  ): Promise<void> {
    const exists =
      subject.kind === 'driver'
        ? await this.driverRepository.existsBy({ id: subject.id })
        : await this.crewMemberRepository.existsBy({ id: subject.id });
    if (!exists) {
      throw new NotFoundException(
        subject.kind === 'driver'
          ? 'El conductor no existe.'
          : 'El integrante de cuadrilla no existe.',
      );
    }
  }

  private async lockSubject(
    manager: EntityManager,
    subject: AvailabilitySubject,
  ): Promise<void> {
    const exists =
      subject.kind === 'driver'
        ? await manager.getRepository(Driver).findOne({
            where: { id: subject.id },
            lock: { mode: 'pessimistic_write' },
          })
        : await manager.getRepository(CrewMember).findOne({
            where: { id: subject.id },
            lock: { mode: 'pessimistic_write' },
          });
    if (!exists) {
      throw new NotFoundException(
        subject.kind === 'driver'
          ? 'El conductor no existe.'
          : 'El integrante de cuadrilla no existe.',
      );
    }
  }

  private parseRange(fromValue: string, toValue: string) {
    const from = parseIsoDateTime(fromValue, 'from');
    const to = parseIsoDateTime(toValue, 'to');
    if (from >= to) {
      throw createApiValidationException(
        [{ field: 'to', reason: 'Debe ser posterior a from.' }],
        'El rango de disponibilidad no es válido.',
      );
    }
    return { from, to };
  }

  private async setAuditContext(
    manager: EntityManager,
    actorId: string,
    requestIp: string,
  ): Promise<void> {
    await manager.query(
      `SELECT set_config('app.current_user_id', $1, true)`,
      [actorId],
    );
    await manager.query(`SELECT set_config('app.request_ip', $1, true)`, [
      requestIp ?? '',
    ]);
  }

  private toResponseWindow(window: StaffAvailability) {
    return {
      startAt: window.startAt.toISOString(),
      endAt: window.endAt.toISOString(),
      isAvailable: window.isAvailable,
    };
  }
}
