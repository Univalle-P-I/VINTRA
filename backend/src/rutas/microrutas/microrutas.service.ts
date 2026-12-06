import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { Barrio } from '../barrios/entities/barrios.entity';
import { toNeighborhoodResponse } from '../barrios/dto/neighborhood-response.mapper';
import { Macroruta } from '../macrorutas/entities/macroruta.entity';
import { lanzarErrorDeCreacionRuta } from '../errores-rutas';
import { CreateMicrorouteDto } from './dto/create-microroute.dto';
import { ListMicroroutesQueryDto } from './dto/list-microroutes-query.dto';
import { MicrorouteContractResponseDto } from './dto/microroute-contract-response.dto';
import { MicrorouteDetailResponseDto } from './dto/microroute-detail-response.dto';
import { MicrorouteNeighborhoodResponseDto } from './dto/microroute-neighborhood-response.dto';
import { ReplaceMicrorouteNeighborhoodsDto } from './dto/replace-microroute-neighborhoods.dto';
import { MicrorutaBarrio } from './entities/microruta-barrio.entity';
import { Microruta } from './entities/microruta.entity';

export type MicrorutaDetalle = Pick<
  Microruta,
  | 'id'
  | 'macroruta'
  | 'nombre'
  | 'codigo'
  | 'geom'
  | 'activo'
  | 'actualizadoEn'
  | 'creadoEn'
> & {
  barrios: MicrorouteNeighborhoodResponseDto[];
};

@Injectable()
export class MicrorutasService {
  constructor(
    @InjectRepository(Microruta)
    private readonly microrutasRepository: Repository<Microruta>,
    @InjectRepository(MicrorutaBarrio)
    private readonly microrutaBarrioRepository: Repository<MicrorutaBarrio>,
    @InjectRepository(Macroruta)
    private readonly macrorutasRepository: Repository<Macroruta>,
    @InjectRepository(Barrio)
    private readonly barriosRepository: Repository<Barrio>,
  ) {}

  async crear(
    dto: CreateMicrorouteDto,
  ): Promise<MicrorouteContractResponseDto> {
    const macroruta = await this.macrorutasRepository.findOne({
      where: { id: dto.macrorouteId },
    });

    if (!macroruta) {
      throw new NotFoundException('Macroruta no encontrada.');
    }

    let id: string;
    try {
      const resultado = await this.microrutasRepository
        .createQueryBuilder()
        .insert()
        .into(Microruta)
        .values({
          nombre: dto.name,
          codigo: dto.code,
          macroruta: { id: dto.macrorouteId },
          activo: true,
          geom: () => 'ST_SetSRID(ST_GeomFromGeoJSON(:geom), 4326)',
        })
        .setParameter('geom', JSON.stringify(dto.geom))
        .returning('id')
        .execute();
      const idInsertado = resultado.raw?.[0]?.id;

      if (typeof idInsertado !== 'string') {
        throw new Error(
          'No se obtuvo el identificador de la microruta creada.',
        );
      }
      id = idInsertado;
    } catch (error) {
      lanzarErrorDeCreacionRuta(
        error,
        'El código de la microruta ya existe.',
      );
    }

    return this.toContractResponse(await this.obtener(id));
  }

  async listar(
    query: ListMicroroutesQueryDto = {},
  ): Promise<MicrorouteContractResponseDto[]> {
    const queryBuilder = this.microrutasRepository
      .createQueryBuilder('microruta')
      .leftJoinAndSelect('microruta.macroruta', 'macroruta')
      .addSelect('ST_AsGeoJSON(microruta.geom)::json', 'geom_json');

    if (query.macrorouteId !== undefined) {
      queryBuilder.andWhere('macroroute.id = :macrorouteId', {
        macrorouteId: query.macrorouteId,
      });
    }

    if (query.isActive !== undefined) {
      queryBuilder.andWhere('microruta.activo = :isActive', {
        isActive: query.isActive,
      });
    }

    const { entities, raw } = await queryBuilder
      .orderBy('microruta.creadoEn', 'ASC')
      .addOrderBy('microruta.id', 'ASC')
      .getRawAndEntities();

    return entities.map((microruta, index) =>
      this.toContractResponse(microruta, raw[index]?.geom_json),
    );
  }

  async obtener(id: string): Promise<MicrorutaDetalle> {
    const { entities, raw } = await this.microrutasRepository
      .createQueryBuilder('microruta')
      .leftJoinAndSelect('microruta.macroruta', 'macroruta')
      .addSelect('ST_AsGeoJSON(microruta.geom)::json', 'geom_json')
      .where('microruta.id = :id', { id })
      .getRawAndEntities();
    const microruta = entities[0];

    if (!microruta) {
      throw new NotFoundException('Microruta no encontrada.');
    }

    microruta.geom = raw[0]?.geom_json;
    return {
      id: microruta.id,
      macroruta: microruta.macroruta,
      nombre: microruta.nombre,
      codigo: microruta.codigo,
      geom: microruta.geom,
      activo: microruta.activo,
      actualizadoEn: microruta.actualizadoEn,
      creadoEn: microruta.creadoEn,
      barrios: await this.cargarBarriosAsociados(id),
    };
  }

  async obtenerContrato(id: string): Promise<MicrorouteDetailResponseDto> {
    const detalle = await this.obtener(id);
    return Object.assign(
      new MicrorouteDetailResponseDto(),
      this.toContractResponse(detalle),
      { neighborhoods: detalle.barrios },
    );
  }

  private toContractResponse(
    microruta: Microruta | MicrorutaDetalle,
    geom: unknown = microruta.geom,
  ): MicrorouteContractResponseDto {
    return {
      id: microruta.id,
      macrorouteId: microruta.macroruta.id,
      code: microruta.codigo,
      name: microruta.nombre,
      geom,
      isActive: microruta.activo,
    };
  }

  async listarBarriosAsociados(
    id: string,
  ): Promise<MicrorouteNeighborhoodResponseDto[]> {
    const microruta = await this.microrutasRepository.findOne({
      where: { id },
    });

    if (!microruta) {
      throw new NotFoundException('Microruta no encontrada.');
    }

    return this.cargarBarriosAsociados(id);
  }

  private async cargarBarriosAsociados(
    id: string,
  ): Promise<MicrorouteNeighborhoodResponseDto[]> {
    const asociaciones = await this.microrutaBarrioRepository.find({
      where: { microruta: { id } },
      relations: { barrio: true },
      order: { ordenVisita: 'ASC' },
    });

    if (asociaciones.length === 0) {
      return [];
    }

    const neighborhoodIds = asociaciones.map(({ barrio }) => barrio.id);
    const { entities, raw } = await this.barriosRepository
      .createQueryBuilder('barrio')
      .addSelect('ST_AsGeoJSON(barrio.geom)::json', 'geom_json')
      .where('barrio.id IN (:...ids)', { ids: neighborhoodIds })
      .getRawAndEntities();
    const geometryById = new Map(
      entities.map((barrio, index) => [barrio.id, raw[index]?.geom_json]),
    );

    return asociaciones.map(({ id: associationId, barrio, ordenVisita }) => ({
      id: associationId,
      microrouteId: id,
      neighborhoodId: barrio.id,
      orderVisit: ordenVisita,
      neighborhood: toNeighborhoodResponse(
        barrio,
        geometryById.get(barrio.id),
      ),
    }));
  }

  async reemplazarBarrios(
    id: string,
    dto: ReplaceMicrorouteNeighborhoodsDto,
  ): Promise<MicrorouteNeighborhoodResponseDto[]> {
    const items = dto.items.map(({ neighborhoodId, orderVisit }) => ({
      neighborhoodIdNormalizado: neighborhoodId.toLowerCase(),
      orderVisit,
    }));
    const neighborhoodIds = items.map(
      ({ neighborhoodIdNormalizado }) => neighborhoodIdNormalizado,
    );

    if (new Set(neighborhoodIds).size !== neighborhoodIds.length) {
      throw new BadRequestException({
        message: 'La solicitud contiene campos no válidos.',
        details: [
          {
            field: 'items',
            reason: 'No se puede repetir un barrio en la misma solicitud.',
          },
        ],
      });
    }

    const visitOrders = items.map(({ orderVisit }) => orderVisit);
    if (new Set(visitOrders).size !== visitOrders.length) {
      throw new BadRequestException({
        message: 'La solicitud contiene campos no válidos.',
        details: [
          {
            field: 'items',
            reason:
              'No se puede repetir un orden de visita en la misma solicitud.',
          },
        ],
      });
    }

    const microruta = await this.microrutasRepository.findOne({
      where: { id },
    });

    if (!microruta) {
      throw new NotFoundException('Microruta no encontrada.');
    }

    const barrios =
      neighborhoodIds.length > 0
        ? await this.barriosRepository.find({
            where: { id: In(neighborhoodIds) },
          })
        : [];
    const barriosPorId = new Map(barrios.map((barrio) => [barrio.id, barrio]));

    if (
      neighborhoodIds.some(
        (neighborhoodId) => !barriosPorId.has(neighborhoodId),
      )
    ) {
      throw new NotFoundException('Uno o más barrios no fueron encontrados.');
    }

    try {
      await this.microrutaBarrioRepository.manager.transaction(
        async (manager) => {
          const associationRepository =
            manager.getRepository(MicrorutaBarrio);
          await associationRepository.delete({ microruta: { id } });
          await associationRepository.save(
            items.map(({ neighborhoodIdNormalizado, orderVisit }) => {
              const barrio = barriosPorId.get(neighborhoodIdNormalizado);
              if (!barrio) {
                throw new NotFoundException(
                  'Uno o más barrios no fueron encontrados.',
                );
              }

              return associationRepository.create({
                microruta,
                barrio,
                ordenVisita: orderVisit,
              });
            }),
          );
        },
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        error.driverError.code === '23505'
      ) {
        if (error.driverError.constraint === 'uq_microroute_neighborhood') {
          const message =
            'Uno o más barrios ya están asociados a la microruta.';
          throw new ConflictException({
            message,
            details: [{ field: 'items', reason: message }],
          });
        }

        if (
          error.driverError.constraint === 'uq_microroute_neighborhood_order'
        ) {
          const message =
            'Uno o más órdenes de visita ya están en uso en la microruta.';
          throw new ConflictException({
            message,
            details: [{ field: 'items', reason: message }],
          });
        }
      }

      throw error;
    }

    return this.listarBarriosAsociados(id);
  }
}
