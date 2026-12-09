import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { ListSchedulesQueryDto } from './dto/list-schedules-query.dto';
import { MicrorouteSchedule } from './entities/microroute-schedule.entity';
import { Schedule } from './entities/schedule.entity';

interface ScheduleListRow {
  id: string;
  name: string | null;
  startTime: string;
  endTime: string;
  isActive: boolean;
  microrouteId: string;
  microrouteName: string;
  daysOfWeek: number[] | string;
  dayAssociations: ScheduleDayAssociation[] | string;
}

export interface ScheduleDayAssociation {
  dayOfWeek: number;
  microrouteScheduleId: string;
}

interface ScheduleResponse {
  id: string;
  name: string | null;
  microrouteId: string;
  microrouteName: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  days: { dayOfWeek: number; microrouteScheduleId: string }[];
  dayAssociations: ScheduleDayAssociation[];
  isActive: boolean;
}

@Injectable()
export class HorariosService {
  constructor(
    @InjectRepository(Schedule)
    private readonly scheduleRepository: Repository<Schedule>,
    private readonly dataSource: DataSource,
    private readonly contextoAuditoria: ContextoAuditoriaService,
  ) {}

  async listar(query: ListSchedulesQueryDto = {}) {
    const queryBuilder = this.scheduleRepository
      .createQueryBuilder('schedule')
      .innerJoin('schedule.microrouteSchedules', 'link')
      .innerJoin('link.microroute', 'microroute')
      .select('schedule.id', 'id')
      .addSelect('schedule.name', 'name')
      .addSelect('schedule.startTime', 'startTime')
      .addSelect('schedule.endTime', 'endTime')
      .addSelect('schedule.isActive', 'isActive')
      .addSelect('microroute.id', 'microrouteId')
      .addSelect('microroute.nombre', 'microrouteName')
      .addSelect(
        'ARRAY_AGG(DISTINCT link.dayOfWeek ORDER BY link.dayOfWeek)',
        'daysOfWeek',
      )
      .addSelect(
        `JSON_AGG(JSON_BUILD_OBJECT(
          'dayOfWeek', link.dayOfWeek,
          'microrouteScheduleId', link.id
        ) ORDER BY link.dayOfWeek)`,
        'dayAssociations',
      )
      .where('link.isActive = true')
      .groupBy('schedule.id')
      .addGroupBy('microroute.id');

    if (query.microrouteId) {
      queryBuilder.andWhere('microroute.id = :microrouteId', {
        microrouteId: query.microrouteId,
      });
    }
    if (query.isActive !== undefined) {
      queryBuilder.andWhere('schedule.isActive = :isActive', { isActive: query.isActive });
    }

    if (query.dayOfWeek !== undefined) {
      queryBuilder.having('BOOL_OR(link.dayOfWeek = :dayOfWeek)', {
        dayOfWeek: query.dayOfWeek,
      });
    }

    if (query.q) {
      queryBuilder.andWhere(
        `(LOWER(COALESCE(schedule.name, '')) LIKE LOWER(:q)
          OR LOWER(microroute.nombre) LIKE LOWER(:q))`,
        { q: `%${query.q}%` },
      );
    }

    const rows = await queryBuilder
      .orderBy('microroute.nombre', 'ASC')
      .addOrderBy('schedule.startTime', 'ASC')
      .addOrderBy('schedule.id', 'ASC')
      .getRawMany<ScheduleListRow>();

    return rows.map((row) => {
      const dayAssociations = this.parseDayAssociations(row.dayAssociations);
      return {
        id: row.id,
        name: row.name,
        microrouteId: row.microrouteId,
        microrouteName: row.microrouteName,
        startTime: row.startTime,
        endTime: row.endTime,
        daysOfWeek: this.parseDays(row.daysOfWeek),
        days: dayAssociations,
        dayAssociations,
        isActive: row.isActive,
      };
    });
  }

  async crear(dto: CreateScheduleDto, actorId: string, requestIp: string) {
    const startTime = this.normalizeTime(dto.startTime);
    const endTime = this.normalizeTime(dto.endTime);
    if (
      this.timeToMilliseconds(endTime) <= this.timeToMilliseconds(startTime)
    ) {
      throw new BadRequestException({
        details: [
          {
            field: 'endTime',
            reason: 'Debe ser posterior a startTime.',
          },
        ],
      });
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.contextoAuditoria.setAuditContext(
          manager,
          actorId,
          requestIp,
        );

        await manager.query(
          'SELECT id FROM microroute WHERE id = $1 FOR UPDATE',
          [dto.microrouteId],
        );
        const microroute = await manager
          .getRepository(Microruta)
          .findOneBy({ id: dto.microrouteId });
        if (!microroute) {
          throw new NotFoundException('La microruta no existe.');
        }
        if (!microroute.activo) {
          throw new ConflictException({
            details: [
              {
                field: 'microrouteId',
                reason: 'No se puede programar una microruta inactiva.',
              },
            ],
          });
        }

        const schedules = manager.getRepository(Schedule);
        const schedule = await schedules.save(
          schedules.create({
            name: dto.name,
            startTime,
            endTime,
            isActive: true,
          }),
        );

        const links = manager.getRepository(MicrorouteSchedule);
        const savedLinks = await links.save(
          dto.daysOfWeek.map((dayOfWeek) =>
            links.create({
              microroute: { id: microroute.id },
              schedule: { id: schedule.id },
              dayOfWeek,
              isActive: true,
            }),
          ),
        );
        const days = savedLinks
          .map((link) => ({
            dayOfWeek: link.dayOfWeek,
            microrouteScheduleId: link.id,
          }))
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

        return {
          id: schedule.id,
          name: schedule.name,
          microrouteId: microroute.id,
          microrouteName: microroute.nombre,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          daysOfWeek: [...dto.daysOfWeek].sort((a, b) => a - b),
          days,
          dayAssociations: days,
          isActive: schedule.isActive,
        };
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }
  }

  async actualizar(
    id: string,
    dto: UpdateScheduleDto,
    actorId: string,
    requestIp: string,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Envía al menos un campo para actualizar el horario.');
    }
    const startTime = dto.startTime
      ? this.normalizeTime(dto.startTime)
      : undefined;
    const endTime = dto.endTime ? this.normalizeTime(dto.endTime) : undefined;
    const existingSchedule = await this.scheduleRepository.findOneBy({ id });
    if (!existingSchedule) {
      throw new NotFoundException('El horario no existe.');
    }
    const nextStart = startTime ?? existingSchedule.startTime;
    const nextEnd = endTime ?? existingSchedule.endTime;
    let updatedFallback: ScheduleResponse | null = null;
    if (this.timeToMilliseconds(nextEnd) <= this.timeToMilliseconds(nextStart)) {
      throw new BadRequestException({
        details: [{ field: 'endTime', reason: 'Debe ser posterior a startTime.' }],
      });
    }

    try {
      await this.dataSource.transaction(async (manager) => {
        await this.contextoAuditoria.setAuditContext(manager, actorId, requestIp);
        const schedules = manager.getRepository(Schedule);
        const schedule = await schedules.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!schedule) throw new NotFoundException('El horario no existe.');

        const linksRepository = manager.getRepository(MicrorouteSchedule);
        const links = await linksRepository.find({
          where: { schedule: { id } },
          relations: { microroute: true },
          order: { dayOfWeek: 'ASC', id: 'ASC' },
        });
        const targetMicrorouteId =
          dto.microrouteId ??
          links.find((link) => link.isActive)?.microroute.id ??
          links[0]?.microroute.id;
        if (!targetMicrorouteId) {
          throw new ConflictException('El horario no tiene microrruta asociada.');
        }

        const selectedDays = dto.daysOfWeek ?? links
          .filter((link) => link.isActive)
          .map((link) => link.dayOfWeek);
        if (dto.daysOfWeek && selectedDays.length === 0) {
          throw new BadRequestException({
            details: [{ field: 'daysOfWeek', reason: 'Selecciona al menos un día.' }],
          });
        }
        if (dto.isActive === true && selectedDays.length === 0) {
          throw new BadRequestException({
            details: [{ field: 'daysOfWeek', reason: 'Selecciona al menos un día para activar el horario.' }],
          });
        }

        await manager.query(
          'SELECT id FROM microroute WHERE id = $1 FOR UPDATE',
          [targetMicrorouteId],
        );
        const route = await manager.getRepository(Microruta).findOneBy({ id: targetMicrorouteId });
        if (!route) throw new NotFoundException('La microruta no existe.');
        const associationNeedsActivation = selectedDays.some((dayOfWeek) => {
          const existing = links.find(
            (link) =>
              link.microroute.id === targetMicrorouteId &&
              link.dayOfWeek === dayOfWeek,
          );
          return !existing?.isActive;
        });
        if (
          (dto.microrouteId || dto.isActive === true || associationNeedsActivation) &&
          !route.activo
        ) {
          throw new ConflictException({
            details: [{ field: 'microrouteId', reason: 'No se puede programar una microruta inactiva.' }],
          });
        }

        schedule.name = dto.name ?? schedule.name;
        schedule.startTime = nextStart;
        schedule.endTime = nextEnd;
        if (dto.isActive !== undefined) schedule.isActive = dto.isActive;
        await schedules.save(schedule);

        // Deactivar el horario no toca sus asociaciones activas: así conserva
        // IDs históricos y el listado puede reconstruir su microrruta/días.
        // Las asignaciones nuevas ya verifican también schedule.isActive.
        if (dto.daysOfWeek !== undefined || dto.microrouteId !== undefined) {
          const selected = new Set(selectedDays);
          for (const link of links) {
            const shouldBeActive =
              link.microroute.id === targetMicrorouteId &&
              selected.has(link.dayOfWeek);
            if (link.isActive !== shouldBeActive) {
              link.isActive = shouldBeActive;
              await linksRepository.save(link);
            }
          }
          for (const dayOfWeek of selectedDays) {
            const existing = links.find(
              (link) => link.microroute.id === targetMicrorouteId && link.dayOfWeek === dayOfWeek,
            );
            if (existing) {
              if (!existing.isActive) {
                existing.isActive = true;
                await linksRepository.save(existing);
              }
            } else {
              const createdLink = await linksRepository.save(linksRepository.create({
                schedule: { id },
                microroute: { id: targetMicrorouteId },
                dayOfWeek,
                isActive: true,
              }));
              links.push(createdLink);
            }
          }
        }

        const responseLinks = links.filter(
          (link) =>
            link.isActive && link.microroute.id === targetMicrorouteId,
        );
        const dayAssociations = responseLinks
          .map((link) => ({
            dayOfWeek: link.dayOfWeek,
            microrouteScheduleId: link.id,
          }))
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
        updatedFallback = {
          id: schedule.id,
          name: schedule.name,
          microrouteId: targetMicrorouteId,
          microrouteName: route.nombre,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          daysOfWeek: responseLinks
            .map((link) => link.dayOfWeek)
            .sort((a, b) => a - b),
          days: dayAssociations,
          dayAssociations,
          isActive: schedule.isActive,
        };
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }

    const result = await this.listar({});
    const updated = result.find((item) => item.id === id);
    if (updated) return updated;
    if (!updatedFallback) {
      throw new ConflictException('El horario no tiene microrruta asociada.');
    }
    return updatedFallback;
  }

  private normalizeTime(value: string): string {
    return value.length === 5 ? `${value}:00` : value;
  }

  private timeToMilliseconds(value: string): number {
    const [hours, minutes, seconds = '0'] = value.split(':');
    return (
      (Number(hours) * 60 + Number(minutes)) * 60 * 1000 +
      Number(seconds) * 1000
    );
  }

  private parseDays(value: number[] | string): number[] {
    const days =
      typeof value === 'string'
        ? value
            .replace(/^\{|\}$/g, '')
            .split(',')
            .filter(Boolean)
            .map(Number)
        : value;
    return days.map(Number).sort((a, b) => a - b);
  }

  private parseDayAssociations(
    value: ScheduleDayAssociation[] | string,
  ): ScheduleDayAssociation[] {
    const associations: ScheduleDayAssociation[] =
      typeof value === 'string'
        ? (JSON.parse(value) as ScheduleDayAssociation[])
        : value;
    return associations
      .map((association) => ({
        dayOfWeek: Number(association.dayOfWeek),
        microrouteScheduleId: String(association.microrouteScheduleId),
      }))
      .sort((a, b) => a.dayOfWeek - b.dayOfWeek);
  }
  private mapDatabaseError(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    if (driverError.code === '23505') {
      throw new ConflictException({
        details: [
          {
            field: 'daysOfWeek',
            reason: 'La programación ya existe para uno de esos días.',
          },
        ],
      });
    }
    if (driverError.code === '23503') {
      throw new NotFoundException('La microruta no existe.');
    }
    if (
      driverError.code === '23514' &&
      driverError.constraint === 'ck_schedule_time_range'
    ) {
      throw new BadRequestException({
        details: [
          {
            field: 'endTime',
            reason: 'Debe ser posterior a startTime.',
          },
        ],
      });
    }
  }
}
