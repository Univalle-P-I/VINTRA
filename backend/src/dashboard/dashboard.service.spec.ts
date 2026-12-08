import { BadRequestException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  it('aggregates counts and applies America/Bogota service-day boundaries', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ count: '7' }])
      .mockResolvedValueOnce([{ count: '4' }])
      .mockResolvedValueOnce([{ count: 2 }])
      .mockResolvedValueOnce([{ count: 3 }])
      .mockResolvedValueOnce([{ count: '1' }])
      .mockResolvedValueOnce([{ count: '2' }])
      .mockResolvedValueOnce([{ count: 5 }]);
    const service = new DashboardService({ query } as unknown as DataSource);

    await expect(service.getSummary({ date: '2026-12-06' })).resolves.toEqual({
      serviceDate: '2026-12-06',
      assignmentsToday: 7,
      vehiclesAvailable: 4,
      crews: 2,
      microroutes: 3,
      alerts: [
        { code: 'ASSIGNMENT_CONFLICT', count: 1 },
        { code: 'VEHICLE_UNAVAILABLE', count: 2 },
        { code: 'MICROROUTE_WITHOUT_SCHEDULE', count: 5 },
      ],
    });
    expect(query).toHaveBeenCalledTimes(7);
    expect(query.mock.calls[0][1]).toEqual([
      new Date('2026-12-06T00:00:00-05:00'),
      new Date('2026-12-07T00:00:00-05:00'),
    ]);
    expect(query.mock.calls[4][0]).toContain('COUNT(DISTINCT assignment_id)');
    expect(query.mock.calls[4][0]).toContain(
      'first_link.microroute_id = second_link.microroute_id',
    );
  });

  it('defaults to today in Bogota and rejects invalid calendar dates', async () => {
    const query = jest.fn().mockResolvedValue([{ count: 0 }]);
    const service = new DashboardService({ query } as unknown as DataSource);

    const summary = await service.getSummary({});
    expect(summary.serviceDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(query).toHaveBeenCalledTimes(7);

    query.mockClear();
    await expect(service.getSummary({ date: '2026-02-31' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(query).not.toHaveBeenCalled();
  });
});
