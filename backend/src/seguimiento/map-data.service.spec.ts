import { BadRequestException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { MapDataQueryDto } from './dto/map-data-query.dto';
import { MapDataService } from './map-data.service';

describe('MapDataService', () => {
  it('returns active route geometry and positions in the frontend shape', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'macro-1',
          name: 'Centro',
          code: 'MAC-01',
          geometry: { type: 'MultiLineString', coordinates: [] },
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'neighborhood-1',
          name: 'Pueblo Nuevo',
          commune: 'Comuna 1',
          geometry: { type: 'MultiPolygon', coordinates: [] },
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'position-1',
          assignmentId: 'assignment-1',
          lat: '3.88',
          lng: '-77.03',
          recordedAt: '2026-12-06T12:00:00.000Z',
          vehiclePlate: 'ABC123',
          microrouteName: 'Centro mañana',
        },
      ]);
    const service = new MapDataService({ query } as unknown as DataSource);

    await expect(service.getMapData(new MapDataQueryDto())).resolves.toEqual({
      macroroutes: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'macro-1',
            geometry: { type: 'MultiLineString', coordinates: [] },
            properties: { name: 'Centro', detail: 'MAC-01', code: 'MAC-01' },
          },
        ],
      },
      microroutes: { type: 'FeatureCollection', features: [] },
      neighborhoods: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'neighborhood-1',
            geometry: { type: 'MultiPolygon', coordinates: [] },
            properties: { name: 'Pueblo Nuevo', commune: 'Comuna 1' },
          },
        ],
      },
      positions: [
        {
          id: 'position-1',
          assignmentId: 'assignment-1',
          lat: 3.88,
          lng: -77.03,
          recordedAt: '2026-12-06T12:00:00.000Z',
          vehiclePlate: 'ABC123',
          microrouteName: 'Centro mañana',
        },
      ],
    });
    expect(query).toHaveBeenCalledTimes(4);
    expect(query.mock.calls[3][0]).toContain('LIMIT $1');
    expect(query.mock.calls[3][1]).toEqual([500]);
  });

  it('filters positions and rejects reversed time ranges', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new MapDataService({ query } as unknown as DataSource);

    await service.getMapData({
      assignmentId: '00000000-0000-4000-8000-000000000001',
      from: '2026-12-06T00:00:00-05:00',
      to: '2026-12-07T00:00:00-05:00',
      limit: 25,
    });
    const [sql, parameters] = query.mock.calls[3];
    expect(sql).toContain('vp.assignment_id = $1::uuid');
    expect(sql).toContain('vp.recorded_at >= $2::timestamptz');
    expect(sql).toContain('vp.recorded_at < $3::timestamptz');
    expect(parameters).toEqual([
      '00000000-0000-4000-8000-000000000001',
      new Date('2026-12-06T00:00:00-05:00'),
      new Date('2026-12-07T00:00:00-05:00'),
      25,
    ]);

    await expect(
      service.getMapData({
        from: '2026-12-07T00:00:00Z',
        to: '2026-12-06T00:00:00Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
