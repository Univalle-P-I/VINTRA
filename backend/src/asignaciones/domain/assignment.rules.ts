import { BadRequestException, ConflictException } from '@nestjs/common';
import { AssignmentStatus } from '../entities/assignment.entity';

export type AssignmentConflict =
  | 'DRIVER_OVERLAP'
  | 'VEHICLE_OVERLAP'
  | 'CREW_OVERLAP'
  | 'MICROROUTE_OVERLAP';

export interface AssignmentResourceIdentity {
  driverId: string;
  crewId: string | null;
  vehicleId: string;
  microrouteId: string;
}

export function getAssignmentConflicts(
  candidate: AssignmentResourceIdentity,
  existing: AssignmentResourceIdentity[],
): AssignmentConflict[] {
  const conflicts = new Set<AssignmentConflict>();
  for (const assignment of existing) {
    if (assignment.driverId === candidate.driverId) {
      conflicts.add('DRIVER_OVERLAP');
    }
    if (assignment.vehicleId === candidate.vehicleId) {
      conflicts.add('VEHICLE_OVERLAP');
    }
    if (candidate.crewId && assignment.crewId === candidate.crewId) {
      conflicts.add('CREW_OVERLAP');
    }
    if (assignment.microrouteId === candidate.microrouteId) {
      conflicts.add('MICROROUTE_OVERLAP');
    }
  }
  return [...conflicts];
}

export const RESOURCE_RESERVING_STATUSES = [
  AssignmentStatus.SCHEDULED,
  AssignmentStatus.IN_PROGRESS,
] as const;

const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<AssignmentStatus, readonly AssignmentStatus[]>
> = {
  [AssignmentStatus.SCHEDULED]: [
    AssignmentStatus.IN_PROGRESS,
    AssignmentStatus.CANCELLED,
  ],
  [AssignmentStatus.IN_PROGRESS]: [
    AssignmentStatus.COMPLETED,
    AssignmentStatus.CANCELLED,
  ],
  [AssignmentStatus.COMPLETED]: [],
  [AssignmentStatus.CANCELLED]: [],
};

export function assertAssignmentStatusTransition(
  current: AssignmentStatus,
  next: AssignmentStatus,
): void {
  if (current === next) return;
  if (!ALLOWED_STATUS_TRANSITIONS[current].includes(next)) {
    throw new ConflictException({
      details: [
        {
          field: 'assignmentStatus',
          reason: `Transición no permitida: ${current} -> ${next}.`,
        },
      ],
    });
  }
}

export function isResourceReserving(
  status: AssignmentStatus,
  isActive: boolean,
): boolean {
  return (
    isActive &&
    (RESOURCE_RESERVING_STATUSES as readonly AssignmentStatus[]).includes(
      status,
    )
  );
}

export function intervalsOverlap(
  firstStart: Date,
  firstEnd: Date,
  secondStart: Date,
  secondEnd: Date,
): boolean {
  return firstStart < secondEnd && secondStart < firstEnd;
}

interface BogotaDateTimeParts {
  dayOfWeek: number;
  date: string;
  millisecondsAfterMidnight: number;
}

const WEEKDAY_NUMBER: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

function getBogotaDateTimeParts(value: Date): BogotaDateTimeParts {
  if (Number.isNaN(value.getTime())) {
    throw new BadRequestException({
      details: [{ field: 'scheduledStartAt', reason: 'Fecha no válida.' }],
    });
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const values = Object.fromEntries(
    parts.map(({ type, value: partValue }) => [type, partValue]),
  );
  const weekday = WEEKDAY_NUMBER[values.weekday];

  if (weekday === undefined) {
    throw new Error('No se pudo determinar el día de la semana en Bogotá.');
  }

  const hour = Number(values.hour);
  const minute = Number(values.minute);
  const second = Number(values.second);

  return {
    dayOfWeek: weekday,
    date: `${values.year}-${values.month}-${values.day}`,
    millisecondsAfterMidnight:
      ((hour * 60 + minute) * 60 + second) * 1000 + value.getUTCMilliseconds(),
  };
}

function timeToMilliseconds(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.(\d+))?$/.exec(value);
  if (!match) {
    throw new Error(`Valor TIME no reconocido desde PostgreSQL: ${value}`);
  }
  const [, hours, minutes, seconds, fractionalSeconds = ''] = match;
  const milliseconds = Number(`0.${fractionalSeconds}`) * 1000;
  return (
    ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 +
    Math.floor(milliseconds)
  );
}

export function assertAssignmentMatchesSchedule(params: {
  scheduledStartAt: Date;
  scheduledEndAt: Date;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}): void {
  const start = getBogotaDateTimeParts(params.scheduledStartAt);
  const end = getBogotaDateTimeParts(params.scheduledEndAt);

  if (params.scheduledStartAt >= params.scheduledEndAt) {
    throw new BadRequestException({
      details: [
        {
          field: 'scheduledEndAt',
          reason: 'Debe ser posterior a scheduledStartAt.',
        },
      ],
    });
  }
  if (start.date !== end.date) {
    throw new BadRequestException({
      details: [
        {
          field: 'scheduledEndAt',
          reason: 'La asignación debe iniciar y terminar el mismo día local.',
        },
      ],
    });
  }
  if (start.dayOfWeek !== params.dayOfWeek) {
    throw new BadRequestException({
      details: [
        {
          field: 'scheduledStartAt',
          reason: 'La fecha no corresponde al día de la programación.',
        },
      ],
    });
  }

  const scheduleStart = timeToMilliseconds(params.startTime);
  const scheduleEnd = timeToMilliseconds(params.endTime);
  if (
    start.millisecondsAfterMidnight < scheduleStart ||
    end.millisecondsAfterMidnight > scheduleEnd
  ) {
    throw new BadRequestException({
      details: [
        {
          field: 'scheduledStartAt',
          reason: 'El intervalo debe estar dentro del horario de la ruta.',
        },
      ],
    });
  }
}
