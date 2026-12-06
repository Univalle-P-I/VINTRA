import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Crew } from '../cuadrillas/entities/crew.entity';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { MicrorouteSchedule } from '../horarios/entities/microroute-schedule.entity';
import { Schedule } from '../horarios/entities/schedule.entity';
import { Driver } from '../personal/entities/driver.entity';
import { PersonalModule } from '../personal/personal.module';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { RutasModule } from '../rutas/rutas.module';
import { UserAccount } from '../users/entities/user-account.entity';
import { Vehiculo } from '../vehiculos/entidades/vehiculo.entity';
import { AsignacionesController } from './asignaciones.controller';
import { AsignacionesService } from './asignaciones.service';
import { AssignmentLog } from './entities/assignment-log.entity';
import { Assignment } from './entities/assignment.entity';

@Module({
  imports: [
    PersonalModule,
    RutasModule,
    TypeOrmModule.forFeature([
      Assignment,
      AssignmentLog,
      UserAccount,
      Driver,
      Crew,
      MicrorouteSchedule,
      Schedule,
      Microruta,
      Vehiculo,
    ]),
  ],
  controllers: [AsignacionesController],
  providers: [AsignacionesService, ContextoAuditoriaService],
})
export class AsignacionesModule {}
