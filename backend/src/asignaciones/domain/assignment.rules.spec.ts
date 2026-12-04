import { ConflictException, BadRequestException } from '@nestjs/common';
import {
  assertAssignmentMatchesSchedule,
  assertAssignmentStatusTransition,
  getAssignmentConflicts,
  intervalsOverlap,
  isResourceReserving,
} from './assignment.rules';
import { AssignmentStatus } from '../entities/assignment.entity';

describe('assignment rules', () => {
  it('reserva recursos solo para asignaciones activas programadas o en curso', () => {
    expect(isResourceReserving(AssignmentStatus.SCHEDULED, true)).toBe(true);
    expect(isResourceReserving(AssignmentStatus.IN_PROGRESS, true)).toBe(true);
    expect(isResourceReserving(AssignmentStatus.COMPLETED, true)).toBe(false);
    expect(isResourceReserving(AssignmentStatus.CANCELLED, true)).toBe(false);
    expect(isResourceReserving(AssignmentStatus.SCHEDULED, false)).toBe(false);
  });

  it('usa intervalos semiabiertos para permitir turnos consecutivos', () => {
    const start = new Date('2026-12-07T11:00:00Z');
    const end = new Date('2026-12-07T15:00:00Z');
    const nextStart = new Date('2026-12-07T15:00:00Z');
    const nextEnd = new Date('2026-12-07T17:00:00Z');

    expect(intervalsOverlap(start, end, nextStart, nextEnd)).toBe(false);
    expect(
      intervalsOverlap(start, end, new Date('2026-12-07T14:59:59Z'), nextEnd),
    ).toBe(true);
  });

  it('identifica conflictos de conductor, vehículo, cuadrilla y microruta', () => {
    expect(
      getAssignmentConflicts(
        {
          driverId: 'driver-1',
          crewId: 'crew-1',
          vehicleId: 'vehicle-1',
          microrouteId: 'microroute-1',
        },
        [
          {
            driverId: 'driver-1',
            crewId: 'crew-1',
            vehicleId: 'vehicle-1',
            microrouteId: 'microroute-1',
          },
        ],
      ),
    ).toEqual([
      'DRIVER_OVERLAP',
      'VEHICLE_OVERLAP',
      'CREW_OVERLAP',
      'MICROROUTE_OVERLAP',
    ]);
  });

  it('no reporta cuadrilla cuando el conductor no tiene una asignada', () => {
    expect(
      getAssignmentConflicts(
        {
          driverId: 'driver-1',
          crewId: null,
          vehicleId: 'vehicle-1',
          microrouteId: 'microroute-1',
        },
        [
          {
            driverId: 'driver-2',
            crewId: 'crew-1',
            vehicleId: 'vehicle-2',
            microrouteId: 'microroute-2',
          },
        ],
      ),
    ).toEqual([]);
  });

  it('aplica el ciclo de estados acordado y conserva estados terminales', () => {
    expect(() =>
      assertAssignmentStatusTransition(
        AssignmentStatus.SCHEDULED,
        AssignmentStatus.IN_PROGRESS,
      ),
    ).not.toThrow();
    expect(() =>
      assertAssignmentStatusTransition(
        AssignmentStatus.IN_PROGRESS,
        AssignmentStatus.CANCELLED,
      ),
    ).not.toThrow();
    expect(() =>
      assertAssignmentStatusTransition(
        AssignmentStatus.COMPLETED,
        AssignmentStatus.SCHEDULED,
      ),
    ).toThrow(ConflictException);
  });

  it('valida día ISO y ventana en hora local de Bogotá', () => {
    expect(() =>
      assertAssignmentMatchesSchedule({
        scheduledStartAt: new Date('2026-12-07T11:00:00Z'),
        scheduledEndAt: new Date('2026-12-07T15:00:00Z'),
        dayOfWeek: 1,
        startTime: '06:00:00',
        endTime: '10:00:00',
      }),
    ).not.toThrow();

    expect(() =>
      assertAssignmentMatchesSchedule({
        scheduledStartAt: new Date('2026-12-07T11:00:00Z'),
        scheduledEndAt: new Date('2026-12-07T15:00:00Z'),
        dayOfWeek: 2,
        startTime: '06:00:00',
        endTime: '10:00:00',
      }),
    ).toThrow(BadRequestException);
  });
});
