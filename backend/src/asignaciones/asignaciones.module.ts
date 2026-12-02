import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AsignacionesController } from './asignaciones.controller';
import { AsignacionesService } from './asignaciones.service';
import { Asignacion } from './entities/asignacion.entity';
import { Horario } from './entities/horario.entity';
import { ProgramacionMicroruta } from './entities/programacion-microruta.entity';
import { Vehiculo } from '../vehiculos/entidades/vehiculo.entity';
import { DriverAvailability } from '../personal/entities/driver-availability.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Asignacion,
      Horario,
      ProgramacionMicroruta,
      Vehiculo,
      DriverAvailability,
    ]),
  ],
  controllers: [AsignacionesController],
  providers: [AsignacionesService],
  exports: [AsignacionesService],
})
export class AsignacionesModule {}
