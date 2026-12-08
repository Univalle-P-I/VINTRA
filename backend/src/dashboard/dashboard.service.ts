import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DashboardSummaryQueryDto } from './dto/dashboard-summary-query.dto';

type CountRow = { count: number | string };

const alertCodes = [
  'ASSIGNMENT_CONFLICT',
  'VEHICLE_UNAVAILABLE',
  'MICROROUTE_WITHOUT_SCHEDULE',
] as const;

@Injectable()
export class DashboardService {
  constructor(private readonly dataSource: DataSource) {}

  async getSummary(query: DashboardSummaryQueryDto) {
    const serviceDate = query.date ?? this.todayInBogota();
    const { start, end } = this.getDateBounds(serviceDate);

    const [assignments, vehicles, crews, microroutes, conflicts, unavailable, unscheduled] =
      await Promise.all([
        this.count(
          `SELECT COUNT(*)::int AS count
           FROM assignment
           WHERE is_active = true
             AND assignment_status <> 'CANCELLED'
             AND scheduled_start_at < $2 AND scheduled_end_at > $1`,
          [start, end],
        ),
        this.count(
          `SELECT COUNT(*)::int AS count
           FROM vehicle
           WHERE is_active = true AND vehicle_status = 'AVAILABLE'`,
        ),
        this.count('SELECT COUNT(*)::int AS count FROM crew WHERE is_active = true'),
        this.count(
          'SELECT COUNT(*)::int AS count FROM microroute WHERE is_active = true',
        ),
        this.countConflictingAssignments(start, end),
        this.count(
          `SELECT COUNT(*)::int AS count
           FROM vehicle
           WHERE is_active = true AND vehicle_status IN ('MAINTENANCE', 'OUT_OF_SERVICE')`,
        ),
        this.count(
          `SELECT COUNT(*)::int AS count
           FROM microroute AS route
           WHERE route.is_active = true
             AND NOT EXISTS (
               SELECT 1
               FROM microroute_schedule AS link
               INNER JOIN schedule ON schedule.id = link.schedule_id
               WHERE link.microroute_id = route.id
                 AND link.is_active = true
                 AND schedule.is_active = true
             )`,
        ),
      ]);

    const counts = [conflicts, unavailable, unscheduled];
    return {
      serviceDate,
      assignmentsToday: assignments,
      vehiclesAvailable: vehicles,
      crews,
      microroutes,
      alerts: alertCodes.map((code, index) => ({ code, count: counts[index] })),
    };
  }

  private async count(sql: string, parameters: unknown[] = []): Promise<number> {
    const [row] = await this.dataSource.query<CountRow[]>(sql, parameters);
    return Number(row?.count ?? 0);
  }

  private async countConflictingAssignments(
    start: Date,
    end: Date,
  ): Promise<number> {
    return this.count(
      `WITH conflicting_pairs AS (
         SELECT first_assignment.id AS first_id,
                second_assignment.id AS second_id
         FROM assignment AS first_assignment
         INNER JOIN assignment AS second_assignment
           ON first_assignment.id < second_assignment.id
          AND first_assignment.scheduled_start_at < second_assignment.scheduled_end_at
          AND first_assignment.scheduled_end_at > second_assignment.scheduled_start_at
         INNER JOIN driver AS first_driver ON first_driver.id = first_assignment.driver_id
         INNER JOIN driver AS second_driver ON second_driver.id = second_assignment.driver_id
         INNER JOIN microroute_schedule AS first_link
           ON first_link.id = first_assignment.microroute_schedule_id
         INNER JOIN microroute_schedule AS second_link
           ON second_link.id = second_assignment.microroute_schedule_id
         WHERE first_assignment.is_active = true
           AND second_assignment.is_active = true
           AND first_assignment.assignment_status IN ('SCHEDULED', 'IN_PROGRESS')
           AND second_assignment.assignment_status IN ('SCHEDULED', 'IN_PROGRESS')
           AND first_assignment.scheduled_start_at < $2
           AND first_assignment.scheduled_end_at > $1
           AND second_assignment.scheduled_start_at < $2
           AND second_assignment.scheduled_end_at > $1
           AND (
             first_assignment.vehicle_id = second_assignment.vehicle_id
             OR first_assignment.driver_id = second_assignment.driver_id
             OR (first_driver.crew_id IS NOT NULL AND first_driver.crew_id = second_driver.crew_id)
             OR first_link.microroute_id = second_link.microroute_id
           )
       )
       SELECT COUNT(DISTINCT assignment_id)::int AS count
       FROM (
         SELECT first_id AS assignment_id FROM conflicting_pairs
         UNION ALL
         SELECT second_id AS assignment_id FROM conflicting_pairs
       ) AS conflicting_assignments`,
      [start, end],
    );
  }

  private todayInBogota(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  private getDateBounds(date: string): { start: Date; end: Date } {
    const [year, month, day] = date.split('-').map(Number);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));
    if (
      calendarDate.getUTCFullYear() !== year ||
      calendarDate.getUTCMonth() !== month - 1 ||
      calendarDate.getUTCDate() !== day
    ) {
      throw new BadRequestException({
        details: [{ field: 'date', reason: 'Debe ser una fecha de calendario válida.' }],
      });
    }

    const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
    const nextDate = [
      nextDay.getUTCFullYear(),
      String(nextDay.getUTCMonth() + 1).padStart(2, '0'),
      String(nextDay.getUTCDate()).padStart(2, '0'),
    ].join('-');

    // Buenaventura uses UTC-05:00 year-round; date boundaries are local service days.
    return {
      start: new Date(`${date}T00:00:00-05:00`),
      end: new Date(`${nextDate}T00:00:00-05:00`),
    };
  }
}
