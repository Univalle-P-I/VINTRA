import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

import { EstadoVehiculo } from '../entidades/vehiculo.entity';
import { toDomainVehicleStatus } from './vehicle-status.transformer';

export class CrearVehiculoDto {
  @IsUUID()
  vehicleTypeId!: string;

  @Transform(({ value }) => toDomainVehicleStatus(value))
  @IsEnum(EstadoVehiculo)
  vehicleStatus!: EstadoVehiculo;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-Z0-9-]{6}$/)
  plate!: string;

  @Transform(({ value }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? value.toString()
      : value,
  )
  @IsString()
  @Matches(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  capacityKg!: string;

  @Transform(({ value }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? value.toString()
      : value,
  )
  @IsString()
  @Matches(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  capacityYd3!: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}
