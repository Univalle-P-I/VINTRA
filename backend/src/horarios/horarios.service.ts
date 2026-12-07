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
  days: { dayOfWeek: number; microrouteScheduleId: string }[] | string;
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
        'dayAssociations',
        'days',
      )
      .where('link.isActive = true')
      .groupBy('schedule.id')
      .addGroupBy('microroute.id');

    if (query.microrouteId) {
      queryBuilder.andWhere('microroute.id = :microrouteId', {
        microrouteId: query.microrouteId,
      });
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

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      microrouteId: row.microrouteId,
      microrouteName: row.microrouteName,
      startTime: row.startTime,
      endTime: row.endTime,
      daysOfWeek: this.parseDays(row.daysOfWeek),
      days: this.parseDayAssociations(row.dayAssociations),
      dayAssociations: this.parseDayAssociations(row.dayAssociations),
      days: this.parseScheduleDays(row.days),
      isActive: row.isActive,
    }));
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
        const dayAssociations = await links.save(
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

        return {
          id: schedule.id,
          name: schedule.name,
          microrouteId: microroute.id,
          microrouteName: microroute.nombre,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          daysOfWeek: [...dto.daysOfWeek].sort((a, b) => a - b),
          days: dayAssociations
            .map((link) => ({
              dayOfWeek: link.dayOfWeek,
              microrouteScheduleId: link.id,
            }))
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek),
          dayAssociations: dayAssociations
          days: savedLinks
            .map((link) => ({
              dayOfWeek: link.dayOfWeek,
              microrouteScheduleId: link.id,
            }))
            .sort((a, b) => a.dayOfWeek - b.dayOfWeek),
          isActive: schedule.isActive,
        };
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }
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
  private parseScheduleDays(
    value: { dayOfWeek: number; microrouteScheduleId: string }[] | string,
  ): { dayOfWeek: number; microrouteScheduleId: string }[] {
    const days: { dayOfWeek: number; microrouteScheduleId: string }[] =
      typeof value === 'string' ? JSON.parse(value) : value;
    return days
      .map((day) => ({
        dayOfWeek: Number(day.dayOfWeek),
        microrouteScheduleId: day.microrouteScheduleId,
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
