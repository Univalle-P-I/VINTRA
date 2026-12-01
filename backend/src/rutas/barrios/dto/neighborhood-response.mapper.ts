import type { Barrio } from '../entities/barrios.entity';
import type { NeighborhoodResponseDto } from './neighborhood-response.dto';

export function toNeighborhoodResponse(
  barrio: Barrio,
  geom: unknown = barrio.geom,
): NeighborhoodResponseDto {
  return {
    id: barrio.id,
    commune: barrio.comuna ?? null,
    name: barrio.nombre,
    geom,
    isActive: barrio.isActive,
  };
}
