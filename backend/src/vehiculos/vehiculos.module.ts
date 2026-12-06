import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';

import { TipoVehiculo } from './entidades/tipo-vehiculo.entity';
import { Vehiculo } from './entidades/vehiculo.entity';
import { VehiculosController } from './vehiculos.controller';
import { VehiculosService } from './vehiculos.service';

@Module({
  imports: [TypeOrmModule.forFeature([TipoVehiculo, Vehiculo])],
  controllers: [VehiculosController],
  providers: [VehiculosService, ContextoAuditoriaService],
  exports: [VehiculosService],
})
export class VehiculosModule {}
