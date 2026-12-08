import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateMacrorouteDto } from './dto/create-macroroute.dto';
import { UpdateMacrorouteGeometryDto } from './dto/update-macroroute-geometry.dto';
import { ListMacroroutesQueryDto } from './dto/list-macroroutes-query.dto';
import { MacrorouteContractResponseDto } from './dto/macroroute-contract-response.dto';
import { MacrorouteDetailResponseDto } from './dto/macroroute-detail-response.dto';
import { Macroruta } from './entities/macroruta.entity';
import { lanzarErrorDeCreacionRuta } from '../errores-rutas';

@Injectable()
export class MacrorutasService {
  constructor(
    @InjectRepository(Macroruta)
    private readonly macrorutasRepository: Repository<Macroruta>,
  ) {}

  async crear(
    dto: CreateMacrorouteDto,
  ): Promise<MacrorouteContractResponseDto> {
    let id: string;
    try {
      const resultado = await this.macrorutasRepository
        .createQueryBuilder()
        .insert()
        .into(Macroruta)
        .values({
          nombre: dto.name,
          codigo: dto.code,
          activo: true,
          geom: () => 'ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326)',
        })
        .setParameter('geom', JSON.stringify(dto.geom))
        .returning('id')
        .execute();
      const idInsertado = resultado.raw?.[0]?.id;

      if (typeof idInsertado !== 'string') {
        throw new Error(
          'No se obtuvo el identificador de la macroruta creada.',
        );
      }

      id = idInsertado;
    } catch (error) {
      lanzarErrorDeCreacionRuta(
        error,
        'El código de la macroruta ya existe.',
      );
    }

    return this.toContractResponse(await this.obtener(id));
  }

  async listar(
    query: ListMacroroutesQueryDto = {},
  ): Promise<MacrorouteContractResponseDto[]> {
    const queryBuilder = this.macrorutasRepository
      .createQueryBuilder('macroruta')
      .addSelect('ST_AsGeoJSON(macroruta.geom)::json', 'geom_json');

    if (query.isActive !== undefined) {
      queryBuilder.andWhere('macroruta.activo = :isActive', {
        isActive: query.isActive,
      });
    }

    const { entities, raw } = await queryBuilder
      .orderBy('macroruta.creadoEn', 'ASC')
      .addOrderBy('macroruta.id', 'ASC')
      .getRawAndEntities();

    return entities.map((macroruta, index) =>
      this.toContractResponse(macroruta, raw[index]?.geom_json),
    );
  }

  async obtener(id: string): Promise<Macroruta> {
    const { entities, raw } = await this.macrorutasRepository
      .createQueryBuilder('macroruta')
      .addSelect('ST_AsGeoJSON(macroruta.geom)::json', 'geom_json')
      .where('macroruta.id = :id', { id })
      .getRawAndEntities();
    const macroruta = entities[0];

    if (!macroruta) {
      throw new NotFoundException('Macroruta no encontrada.');
    }

    macroruta.geom = raw[0]?.geom_json;
    return macroruta;
  }

  async obtenerContrato(id: string): Promise<MacrorouteDetailResponseDto> {
    return this.toContractResponse(await this.obtener(id));
  }

  async actualizarGeometria(
    id: string,
    dto: UpdateMacrorouteGeometryDto,
  ): Promise<MacrorouteContractResponseDto> {
    const resultado = await this.macrorutasRepository
      .createQueryBuilder()
      .update(Macroruta)
      .set({
        geom: () => 'ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326)',
      })
      .where('id = :id', { id })
      .setParameter('geom', JSON.stringify(dto.geom))
      .execute();

    if (!resultado.affected) {
      throw new NotFoundException('Macroruta no encontrada.');
    }

    return this.obtenerContrato(id);
  }

  private toContractResponse(
    macroruta: Macroruta,
    geom: unknown = macroruta.geom,
  ): MacrorouteContractResponseDto {
    return {
      id: macroruta.id,
      code: macroruta.codigo,
      name: macroruta.nombre,
      geom,
      isActive: macroruta.activo,
    };
  }
}
