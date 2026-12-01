import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ListNeighborhoodsQueryDto } from './dto/list-neighborhoods-query.dto';
import { NeighborhoodResponseDto } from './dto/neighborhood-response.dto';
import { toNeighborhoodResponse } from './dto/neighborhood-response.mapper';
import { Barrio } from './entities/barrios.entity';

@Injectable()
export class BarriosService {
  constructor(
    @InjectRepository(Barrio)
    private readonly barriosRepository: Repository<Barrio>,
  ) {}

  async listar(
    query: ListNeighborhoodsQueryDto = {},
  ): Promise<NeighborhoodResponseDto[]> {
    const queryBuilder = this.barriosRepository
      .createQueryBuilder('barrio')
      .addSelect('ST_AsGeoJSON(barrio.geom)::json', 'geom_json');

    if (query.isActive !== undefined) {
      queryBuilder.andWhere('barrio.isActive = :isActive', {
        isActive: query.isActive,
      });
    }

    const { entities, raw } = await queryBuilder
      .orderBy('barrio.nombre', 'ASC')
      .addOrderBy('barrio.id', 'ASC')
      .getRawAndEntities();

    return entities.map((barrio, index) =>
      toNeighborhoodResponse(barrio, raw[index]?.geom_json),
    );
  }

  async obtener(id: string): Promise<NeighborhoodResponseDto> {
    const { entities, raw } = await this.barriosRepository
      .createQueryBuilder('barrio')
      .addSelect('ST_AsGeoJSON(barrio.geom)::json', 'geom_json')
      .where('barrio.id = :id', { id })
      .getRawAndEntities();
    const barrio = entities[0];

    if (!barrio) {
      throw new NotFoundException('Barrio no encontrado.');
    }

    return toNeighborhoodResponse(barrio, raw[0]?.geom_json);
  }
}
