import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  FindOptionsWhere,
  LessThan,
  LessThanOrEqual,
  In,
  MoreThan,
  MoreThanOrEqual,
  Between,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { roles } from '../common/enums/roles.enum';
import { Crew } from '../cuadrillas/entities/crew.entity';
import { Driver } from '../personal/entities/driver.entity';
import { DriverAvailability } from '../personal/entities/driver-availability.entity';
import { parseIsoDateTime } from '../personal/validators/is-iso-date-time-with-zone';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { isVehicleAssignable } from '../vehiculos/domain/estado-vehiculo.rules';
import { Vehiculo } from '../vehiculos/entidades/vehiculo.entity';
import {
  ESTADO_ASIGNACION_INICIAL,
  ESTADOS_ASIGNACION_VIGENTES,
  PG_VIOLACION_UNICA,
} from './asignaciones.constants';
import { construirVentana, diaIso, fechaLocalBogota } from './asignaciones.utils';
import { CrearAsignacionDto } from './dto/crear-asignacion.dto';
import { ListAsignacionesQueryDto } from './dto/list-asignaciones-query.dto';
import { Asignacion } from './entities/asignacion.entity';
import { Horario } from './entities/horario.entity';
import { ProgramacionMicroruta } from './entities/programacion-microruta.entity';

interface Motivo {
  field: string;
  reason: string;
}

type ConflictoAsignacion = 'CREW_OVERLAP' | 'VEHICLE_OVERLAP';

interface IntegranteCuadrillaFila {
  id: string;
  full_name: string;
}

export interface AsignacionResponse {
  id: string;
  driverId: string;
  microrouteScheduleId: string;
  vehicleId: string;
  assignmentStatus: Asignacion['estado'];
  scheduledStartAt: string;
  scheduledEndAt: string;
  startedAt: string | null;
  endedAt: string | null;
  isActive: boolean;
  crew?: { id: string; name: string };
  microroute?: { id: string; name: string };
  vehicle?: { id: string; plate: string };
  conflicts: ConflictoAsignacion[];
}

interface ConflictoFila {
  id: string;
  crew_overlap: boolean;
  vehicle_overlap: boolean;
}

function proyectarAsignacion(
  asignacion: Asignacion,
  conflicts: ConflictoAsignacion[],
): AsignacionResponse {
  return {
    id: asignacion.id,
    driverId: asignacion.conductorId,
    microrouteScheduleId: asignacion.programacionId,
    vehicleId: asignacion.vehiculoId,
    assignmentStatus: asignacion.estado,
    scheduledStartAt: asignacion.inicioProgramado.toISOString(),
    scheduledEndAt: asignacion.finProgramado.toISOString(),
    startedAt: asignacion.inicioReal?.toISOString() ?? null,
    endedAt: asignacion.finReal?.toISOString() ?? null,
    isActive: asignacion.activo,
    ...(asignacion.conductor?.crew
      ? {
          crew: {
            id: asignacion.conductor.crew.id,
            name: asignacion.conductor.crew.name,
          },
        }
      : {}),
    ...(asignacion.programacion?.microruta
      ? {
          microroute: {
            id: asignacion.programacion.microruta.id,
            name: asignacion.programacion.microruta.nombre,
          },
        }
      : {}),
    ...(asignacion.vehiculo
      ? {
          vehicle: {
            id: asignacion.vehiculo.id,
            plate: asignacion.vehiculo.placa.trim(),
          },
        }
      : {}),
    conflicts,
  };
}

/** 409 de negocio: `message` resume y `details` explica el motivo por campo. */
function conflicto(message: string, details: Motivo[]): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    message,
    details,
  });
}

function esViolacionUnica(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const directo = (error as { code?: unknown }).code;
  const driver = (error as { driverError?: { code?: unknown } }).driverError
    ?.code;
  return directo === PG_VIOLACION_UNICA || driver === PG_VIOLACION_UNICA;
}

@Injectable()
export class AsignacionesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Asignacion)
    private readonly asignacionesRepository: Repository<Asignacion>,
  ) {}

  /**
   * Crea una asignación en una única transacción.
   *
   * Para que dos solicitudes simultáneas no creen una doble asignación, la
   * transacción bloquea (FOR UPDATE) programación, microruta, horario,
   * conductor, disponibilidad, cuadrilla, sus integrantes y vehículo siempre
   * en ese orden:
   * la segunda solicitud espera, ve la asignación de la primera y responde 409.
   * Si la BD rechaza igualmente por restricción única (23505), también se
   * responde 409.
   */
  async crear(dto: CrearAsignacionDto): Promise<AsignacionResponse> {
    try {
      return await this.dataSource.transaction((manager) =>
        this.crearEnTransaccion(manager, dto),
      );
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw conflicto(
          'Ya existe una asignación para esa programación y hora.',
          [
            {
              field: 'microrouteScheduleId',
              reason:
                'Ya hay una asignación con esa programación y hora de inicio.',
            },
          ],
        );
      }
      throw error;
    }
  }

  async listar(query: ListAsignacionesQueryDto): Promise<AsignacionResponse[]> {
    const from = query.from ? parseIsoDateTime(query.from, 'from') : undefined;
    const to = query.to ? parseIsoDateTime(query.to, 'to') : undefined;
    if (from && to && from > to) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'El rango de fechas no es válido.',
        details: [
          { field: 'to', reason: 'Debe ser igual o posterior a from.' },
        ],
      });
    }

    const where: FindOptionsWhere<Asignacion> = {};
    if (query.crewId) where.conductor = { crewId: query.crewId };
    if (query.vehicleId) where.vehiculoId = query.vehicleId;
    if (query.microrouteId) {
      where.programacion = { microrutaId: query.microrouteId };
    }
    if (from && to) {
      where.inicioProgramado = Between(from, to);
    } else if (from) {
      where.inicioProgramado = MoreThanOrEqual(from);
    } else if (to) {
      where.inicioProgramado = LessThanOrEqual(to);
    }

    const asignaciones = await this.asignacionesRepository.find({
      where,
      relations: {
        conductor: { crew: true },
        programacion: { microruta: true },
        vehiculo: true,
      },
      order: { inicioProgramado: 'DESC' },
    });
    const conflictos = await this.obtenerConflictos(
      asignaciones.map((asignacion) => asignacion.id),
    );
    return asignaciones.map((asignacion) =>
      proyectarAsignacion(asignacion, conflictos.get(asignacion.id) ?? []),
    );
  }

  async obtener(
    id: string,
    user: AuthenticatedUser,
  ): Promise<AsignacionResponse> {
    const asignacion = await this.asignacionesRepository.findOne({
      where: { id },
      relations: {
        conductor: { crew: true },
        programacion: { microruta: true },
        vehiculo: true,
      },
    });

    if (!asignacion) {
      throw new NotFoundException('Asignación no encontrada.');
    }

    const puedeConsultarTodas =
      user.roles.includes(roles.ADMIN) ||
      user.roles.includes(roles.OPERATOR);
    if (
      !puedeConsultarTodas &&
      asignacion.conductor?.userAccountId !== user.id
    ) {
      throw new NotFoundException('Asignación no encontrada.');
    }

    const conflictos = await this.obtenerConflictos([asignacion.id]);
    return proyectarAsignacion(
      asignacion,
      conflictos.get(asignacion.id) ?? [],
    );
  }

  private async crearEnTransaccion(
    manager: EntityManager,
    dto: CrearAsignacionDto,
  ): Promise<AsignacionResponse> {
    const lock = { mode: 'pessimistic_write' } as const;
    const inicio = parseIsoDateTime(
      dto.scheduledStartAt,
      'scheduledStartAt',
    );
    const fin = parseIsoDateTime(dto.scheduledEndAt, 'scheduledEndAt');
    if (fin <= inicio) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'El rango de la asignación no es válido.',
        details: [
          {
            field: 'scheduledEndAt',
            reason: 'Debe ser posterior a scheduledStartAt.',
          },
        ],
      });
    }

    // 1. Existencia (orden fijo de bloqueo).
    const programacion = await manager.findOne(ProgramacionMicroruta, {
      where: { id: dto.microrouteScheduleId },
      lock,
    });
    if (!programacion) {
      throw new NotFoundException('Programación de microruta no encontrada.');
    }

    const microruta = await manager.findOne(Microruta, {
      where: { id: programacion.microrutaId },
      lock,
    });
    const horario = await manager.findOne(Horario, {
      where: { id: programacion.horarioId },
      lock,
    });
    if (!microruta || !horario) {
      throw new NotFoundException(
        'La programación no tiene microruta u horario válidos.',
      );
    }

    const conductor = await manager.findOne(Driver, {
      where: { id: dto.driverId },
      lock,
    });
    if (!conductor) {
      throw new NotFoundException('Conductor no encontrado.');
    }

    const ventanaConductor = await manager.findOne(DriverAvailability, {
      where: {
        driverId: conductor.id,
        startAt: LessThanOrEqual(inicio),
        endAt: MoreThanOrEqual(fin),
        isAvailable: true,
      },
      lock,
    });

    const cuadrilla = conductor.crewId
      ? await manager.findOne(Crew, { where: { id: conductor.crewId }, lock })
      : null;

    const integrantesActivos: IntegranteCuadrillaFila[] = cuadrilla
      ? ((await manager.query(
          `SELECT cm.id,
                  cm.full_name
           FROM crew_member cm
           WHERE cm.crew_id = $1
             AND cm.is_active = TRUE
           ORDER BY cm.id
           FOR UPDATE OF cm`,
          [cuadrilla.id],
        )) as IntegranteCuadrillaFila[])
      : [];
    const idsDisponibles = new Set<string>();
    if (integrantesActivos.length > 0) {
      const ventanasDisponibles = (await manager.query(
        `SELECT crew_member_id
         FROM crew_member_availability
         WHERE crew_member_id = ANY($1::uuid[])
           AND start_at <= $2
           AND end_at >= $3
           AND is_available = TRUE`,
        [
          integrantesActivos.map((integrante) => integrante.id),
          inicio,
          fin,
        ],
      )) as { crew_member_id: string }[];
      for (const ventana of ventanasDisponibles) {
        idsDisponibles.add(ventana.crew_member_id);
      }
    }
    const vehiculo = await manager.findOne(Vehiculo, {
      where: { id: dto.vehicleId },
      lock,
    });
    if (!vehiculo) {
      throw new NotFoundException('Vehículo no encontrado.');
    }

    // 2. La ventana debe corresponder al día y franja de la programación.
    const fechaInicio = fechaLocalBogota(inicio);
    const fechaFin = fechaLocalBogota(fin);
    if (
      fechaInicio !== fechaFin ||
      diaIso(fechaInicio) !== programacion.diaSemana
    ) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'El horario no corresponde al día de la programación.',
        details: [
          {
            field: 'scheduledStartAt',
            reason: `La programación corresponde al día ${programacion.diaSemana} (1=lunes … 7=domingo) en America/Bogota.`,
          },
        ],
      });
    }
    const ventanaProgramada = construirVentana(
      fechaInicio,
      horario.horaInicio,
      horario.horaFin,
    );
    if (inicio < ventanaProgramada.inicio || fin > ventanaProgramada.fin) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'El horario excede la franja de la programación.',
        details: [
          {
            field: 'scheduledStartAt',
            reason:
              'scheduledStartAt y scheduledEndAt deben quedar dentro de la franja seleccionada.',
          },
        ],
      });
    }

    // 3. Habilitación y disponibilidad.
    const noDisponibles = this.motivosNoDisponible(
      programacion,
      microruta,
      horario,
      conductor,
      cuadrilla,
      vehiculo,
    );
    if (!ventanaConductor) {
      noDisponibles.push({
        field: 'driverId',
        reason:
          'El conductor debe tener una ventana disponible que cubra toda la asignación.',
      });
    }
    for (const integrante of integrantesActivos) {
      if (!idsDisponibles.has(integrante.id)) {
        noDisponibles.push({
          field: 'crewMemberAvailability',
          reason: `El integrante ${integrante.full_name} (${integrante.id}) debe tener una ventana disponible que cubra toda la asignación.`,
        });
      }
    }
    if (noDisponibles.length > 0) {
      throw conflicto(
        'Recursos no disponibles para la asignación.',
        noDisponibles,
      );
    }

    // 4. Conflicto temporal con asignaciones vigentes.
    const ocupados = await this.motivosOcupado(manager, {
      conductor,
      vehiculo,
      microrutaId: microruta.id,
      inicio,
      fin,
    });
    if (ocupados.length > 0) {
      throw conflicto('Recursos ya asignados en ese horario.', ocupados);
    }

    // 5. Persistencia.
    const asignacion = manager.create(Asignacion, {
      conductorId: conductor.id,
      programacionId: programacion.id,
      vehiculoId: vehiculo.id,
      estado: dto.assignmentStatus ?? ESTADO_ASIGNACION_INICIAL,
      inicioProgramado: inicio,
      finProgramado: fin,
      inicioReal: null,
      finReal: null,
      activo: true,
    });

    const guardada = await manager.save(asignacion);
    guardada.conductor = conductor;
    if (cuadrilla) guardada.conductor.crew = cuadrilla;
    guardada.programacion = programacion;
    guardada.programacion.microruta = microruta;
    guardada.programacion.horario = horario;
    guardada.vehiculo = vehiculo;
    return proyectarAsignacion(guardada, []);
  }

  private motivosNoDisponible(
    programacion: ProgramacionMicroruta,
    microruta: Microruta,
    horario: Horario,
    conductor: Driver,
    cuadrilla: Crew | null,
    vehiculo: Vehiculo,
  ): Motivo[] {
    const motivos: Motivo[] = [];

    if (!programacion.activo || !horario.activo) {
      motivos.push({
        field: 'microrouteScheduleId',
        reason: 'La programación o su horario están inactivos.',
      });
    }
    if (!microruta.activo) {
      motivos.push({
        field: 'microrouteScheduleId',
        reason: 'La microruta está inactiva.',
      });
    }
    if (!conductor.isActive || conductor.endedAt) {
      motivos.push({
        field: 'driverId',
        reason: 'El conductor está inhabilitado o ya no está vinculado.',
      });
    }
    if (!conductor.crewId || !cuadrilla || !cuadrilla.isActive) {
      motivos.push({
        field: 'driverId',
        reason: 'El conductor debe pertenecer a una cuadrilla activa.',
      });
    }
    if (!isVehicleAssignable({ activo: vehiculo.activo, estado: vehiculo.estado })) {
      motivos.push({
        field: 'vehicleId',
        reason: 'El vehículo debe estar activo y disponible.',
      });
    }

    return motivos;
  }

  private async obtenerConflictos(
    ids: string[],
  ): Promise<Map<string, ConflictoAsignacion[]>> {
    const resultado = new Map(
      ids.map((id) => [id, [] as ConflictoAsignacion[]]),
    );
    if (ids.length === 0) {
      return resultado;
    }

    const filas = (await this.dataSource.query(
      `SELECT assignment.id,
              EXISTS (
                SELECT 1
                FROM assignment other
                WHERE other.id <> assignment.id
                  AND other.vehicle_id = assignment.vehicle_id
                  AND other.is_active = TRUE
                  AND other.assignment_status IN ('SCHEDULED', 'IN_PROGRESS')
                  AND other.scheduled_start_at < assignment.scheduled_end_at
                  AND other.scheduled_end_at > assignment.scheduled_start_at
              ) AS vehicle_overlap,
              (
                driver.crew_id IS NOT NULL
                AND EXISTS (
                  SELECT 1
                  FROM assignment other
                  JOIN driver other_driver ON other_driver.id = other.driver_id
                  WHERE other.id <> assignment.id
                    AND other_driver.crew_id = driver.crew_id
                    AND other.is_active = TRUE
                    AND other.assignment_status IN ('SCHEDULED', 'IN_PROGRESS')
                    AND other.scheduled_start_at < assignment.scheduled_end_at
                    AND other.scheduled_end_at > assignment.scheduled_start_at
                )
              ) AS crew_overlap
       FROM assignment
       JOIN driver ON driver.id = assignment.driver_id
       WHERE assignment.id = ANY($1::uuid[])
         AND assignment.is_active = TRUE
         AND assignment.assignment_status IN ('SCHEDULED', 'IN_PROGRESS')`,
      [ids],
    )) as ConflictoFila[];

    for (const fila of filas) {
      const conflictos = resultado.get(fila.id);
      if (!conflictos) continue;
      if (fila.crew_overlap) conflictos.push('CREW_OVERLAP');
      if (fila.vehicle_overlap) conflictos.push('VEHICLE_OVERLAP');
    }

    return resultado;
  }

  /**
   * Busca asignaciones vigentes que se solapan en el tiempo y comparten
   * conductor, vehículo, cuadrilla o microruta con la solicitada.
   */
  private async motivosOcupado(
    manager: EntityManager,
    datos: {
      conductor: Driver;
      vehiculo: Vehiculo;
      microrutaId: string;
      inicio: Date;
      fin: Date;
    },
  ): Promise<Motivo[]> {
    const { conductor, vehiculo, microrutaId, inicio, fin } = datos;
    // Intervalos [inicio, fin): se solapan si existente.inicio < fin y existente.fin > inicio.
    const solapada = {
      activo: true,
      estado: In(ESTADOS_ASIGNACION_VIGENTES),
      inicioProgramado: LessThan(fin),
      finProgramado: MoreThan(inicio),
    };

    const existentes = await manager.find(Asignacion, {
      where: [
        { ...solapada, conductorId: conductor.id },
        { ...solapada, vehiculoId: vehiculo.id },
        { ...solapada, programacion: { microrutaId } },
        ...(conductor.crewId
          ? [{ ...solapada, conductor: { crewId: conductor.crewId } }]
          : []),
      ],
      relations: { conductor: true, programacion: true },
    });

    const motivos: Motivo[] = [];
    if (existentes.some((a) => a.conductorId === conductor.id)) {
      motivos.push({
        field: 'driverId',
        reason:
          'El conductor ya tiene una asignación que se cruza en ese horario.',
      });
    }
    if (existentes.some((a) => a.vehiculoId === vehiculo.id)) {
      motivos.push({
        field: 'vehicleId',
        reason: 'El vehículo ya está ocupado en ese horario.',
      });
    }
    if (existentes.some((a) => a.programacion?.microrutaId === microrutaId)) {
      motivos.push({
        field: 'microrouteScheduleId',
        reason: 'La microruta ya está asignada en ese horario.',
      });
    }
    if (
      conductor.crewId &&
      existentes.some((a) => a.conductor?.crewId === conductor.crewId)
    ) {
      motivos.push({
        field: 'driverId',
        reason: 'La cuadrilla del conductor ya está ocupada en ese horario.',
      });
    }

    return motivos;
  }
}
