import { Transform } from 'class-transformer';
import { IsEnum, IsString, MaxLength, ValidateIf } from 'class-validator';

import { EstadoVehiculo } from '../entidades/vehiculo.entity';
import { toDomainVehicleStatus } from './vehicle-status.transformer';

export class ActualizarEstadoVehiculoDto {
  @Transform(({ value }) => toDomainVehicleStatus(value))
  @IsEnum(EstadoVehiculo)
  vehicleStatus!: EstadoVehiculo;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}
