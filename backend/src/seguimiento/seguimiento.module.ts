import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VehiclePosition } from './entities/vehicle-position.entity';
import { SeguimientoController } from './seguimiento.controller';
import { SeguimientoService } from './seguimiento.service';
import { MapDataController } from './map-data.controller';
import { MapDataService } from './map-data.service';

@Module({
  imports: [TypeOrmModule.forFeature([VehiclePosition])],
  controllers: [SeguimientoController, MapDataController],
  providers: [SeguimientoService, MapDataService],
  // Asignaciones (#130) y los recursos operativos se integrarán después.
  exports: [SeguimientoService, MapDataService, TypeOrmModule],
})
export class SeguimientoModule {}
