import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

import { EstadoVehiculo } from '../entidades/vehiculo.entity';

export class CrearVehiculoDto {
  @IsUUID()
  vehicleTypeId!: string;

  @IsEnum(EstadoVehiculo)
  vehicleStatus!: EstadoVehiculo;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(6, 6)
  @Matches(/^[A-Z0-9-]{6}$/)
  plate!: string;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  capacityKg!: number;

  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  capacityYd3!: number;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}
