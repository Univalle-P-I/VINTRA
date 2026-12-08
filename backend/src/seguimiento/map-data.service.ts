import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MapDataQueryDto } from './dto/map-data-query.dto';

type GeometryRow = {
  id: string;
  name: string;
  code?: string;
  commune?: string | null;
  macrorouteId?: string;
  geometry: unknown;
};

type PositionRow = {
  id: string;
  assignmentId: string;
  lat: number | string;
  lng: number | string;
  recordedAt: Date | string;
  vehiclePlate?: string | null;
  microrouteName?: string | null;
};

@Injectable()
export class MapDataService {
  constructor(private readonly dataSource: DataSource) {}

  async getMapData(query: MapDataQueryDto) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from >= to) {
      throw new BadRequestException({
        details: [{ field: 'to', reason: 'Debe ser posterior a from.' }],
      });
    }

    const [macroroutes, microroutes, neighborhoods, positions] =
      await Promise.all([
        this.dataSource.query<GeometryRow[]>(`
          SELECT id::text AS id, name, code,
                 ST_AsGeoJSON(geom)::json AS geometry
          FROM macroroute
          WHERE is_active = true
          ORDER BY name ASC, id ASC
        `),
        this.dataSource.query<GeometryRow[]>(`
          SELECT route.id::text AS id, route.name, route.code,
                 route.macroroute_id::text AS "macrorouteId",
                 ST_AsGeoJSON(route.geom)::json AS geometry
          FROM microroute AS route
          INNER JOIN macroroute AS parent ON parent.id = route.macroroute_id
          WHERE route.is_active = true AND parent.is_active = true
          ORDER BY route.name ASC, route.id ASC
        `),
        this.dataSource.query<GeometryRow[]>(`
          SELECT id::text AS id, name, commune,
                 ST_AsGeoJSON(geom)::json AS geometry
          FROM btura_neighborhood
          WHERE is_active = true
          ORDER BY name ASC, id ASC
        `),
        this.listPositions(query, from, to),
      ]);

    return {
      macroroutes: this.featureCollection(macroroutes),
      microroutes: this.featureCollection(microroutes),
      neighborhoods: this.featureCollection(neighborhoods),
      positions: positions.map((position) => ({
        id: position.id,
        assignmentId: position.assignmentId,
        lat: Number(position.lat),
        lng: Number(position.lng),
        recordedAt: new Date(position.recordedAt).toISOString(),
        ...(position.vehiclePlate ? { vehiclePlate: position.vehiclePlate.trim() } : {}),
        ...(position.microrouteName ? { microrouteName: position.microrouteName } : {}),
      })),
    };
  }

  private async listPositions(
    query: MapDataQueryDto,
    from: Date | undefined,
    to: Date | undefined,
  ): Promise<PositionRow[]> {
    const filters = ['vp.is_active = true'];
    const parameters: unknown[] = [];
    const bind = (value: unknown) => {
      parameters.push(value);
      return `$${parameters.length}`;
    };

    if (query.assignmentId) {
      filters.push(`vp.assignment_id = ${bind(query.assignmentId)}::uuid`);
    }
    if (from) filters.push(`vp.recorded_at >= ${bind(from)}::timestamptz`);
    if (to) filters.push(`vp.recorded_at < ${bind(to)}::timestamptz`);
    const limit = bind(query.limit ?? 500);

    return this.dataSource.query<PositionRow[]>(
      `
        SELECT vp.id::text AS id,
               vp.assignment_id::text AS "assignmentId",
               ST_Y(vp.geom) AS lat,
               ST_X(vp.geom) AS lng,
               vp.recorded_at AS "recordedAt",
               vehicle.plate AS "vehiclePlate",
               route.name AS "microrouteName"
        FROM vehicle_position AS vp
        INNER JOIN assignment ON assignment.id = vp.assignment_id
        LEFT JOIN vehicle ON vehicle.id = assignment.vehicle_id
        LEFT JOIN microroute_schedule AS link
          ON link.id = assignment.microroute_schedule_id
        LEFT JOIN microroute AS route ON route.id = link.microroute_id
        WHERE ${filters.join(' AND ')}
        ORDER BY vp.recorded_at DESC, vp.id DESC
        LIMIT ${limit}
      `,
      parameters,
    );
  }

  private featureCollection(rows: GeometryRow[]) {
    return {
      type: 'FeatureCollection' as const,
      features: rows.map((row) => ({
        type: 'Feature' as const,
        id: row.id,
        geometry: row.geometry,
        properties: {
          name: row.name,
          ...(row.code ? { detail: row.code, code: row.code } : {}),
          ...(row.commune ? { commune: row.commune } : {}),
          ...(row.macrorouteId ? { macrorouteId: row.macrorouteId } : {}),
        },
      })),
    };
  }
}
