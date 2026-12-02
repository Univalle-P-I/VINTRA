import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

import { EstadoVehiculo } from '../entidades/vehiculo.entity';
import { toDomainVehicleStatus } from './vehicle-status.transformer';

export class ActualizarVehiculoDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  vehicleTypeId?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => toDomainVehicleStatus(value))
  @IsEnum(EstadoVehiculo)
  vehicleStatus?: EstadoVehiculo;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-Z0-9-]{6}$/)
  plate?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? value.toString()
      : value === undefined
        ? undefined
        : null,
  )
  @IsString()
  @Matches(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  capacityKg?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) =>
    typeof value === 'number' && Number.isFinite(value)
      ? value.toString()
      : value === undefined
        ? undefined
        : null,
  )
  @IsString()
  @Matches(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/)
  capacityYd3?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}
