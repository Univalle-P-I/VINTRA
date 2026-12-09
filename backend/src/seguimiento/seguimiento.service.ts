import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VehiclePosition } from './entities/vehicle-position.entity';

/**
 * Repositorio base para las operaciones de posición por asignación, aún pendientes.
 * La consulta de datos del mapa está en MapDataService.
 */
@Injectable()
export class SeguimientoService {
  constructor(
    @InjectRepository(VehiclePosition)
    protected readonly vehiclePositionRepository: Repository<VehiclePosition>,
  ) {}
}