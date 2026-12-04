import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { HorariosController } from './horarios.controller';
import { HorariosService } from './horarios.service';
import { MicrorouteSchedule } from './entities/microroute-schedule.entity';
import { Schedule } from './entities/schedule.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Schedule, MicrorouteSchedule, Microruta]),
  ],
  controllers: [HorariosController],
  providers: [HorariosService],
  exports: [HorariosService],
})
export class HorariosModule {}
