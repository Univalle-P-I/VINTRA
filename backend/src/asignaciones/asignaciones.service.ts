import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  EntityManager,
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { roles } from '../common/enums/roles.enum';
import { Crew } from '../cuadrillas/entities/crew.entity';
import { CrewMember } from '../personal/entities/crew-member.entity';
import { MicrorouteSchedule } from '../horarios/entities/microroute-schedule.entity';
import { Schedule } from '../horarios/entities/schedule.entity';
import { Driver } from '../personal/entities/driver.entity';
import { StaffAvailabilityService } from '../personal/staff-availability.service';
import { Microruta } from '../rutas/microrutas/entities/microruta.entity';
import { MicrorutasService } from '../rutas/microrutas/microrutas.service';
import { UserAccount } from '../users/entities/user-account.entity';
import {
  assertAssignmentMatchesSchedule,
  assertAssignmentStatusTransition,
  AssignmentConflict,
  getAssignmentConflicts,
  intervalsOverlap,
  isResourceReserving,
  RESOURCE_RESERVING_STATUSES,
} from './domain/assignment.rules';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { ListAssignmentsQueryDto } from './dto/list-assignments-query.dto';
import { MyAssignmentsQueryDto } from './dto/my-assignments-query.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { WorkOrderDTO } from './dto/work-order.dto';
import { Assignment, AssignmentStatus } from './entities/assignment.entity';
import { AssignmentLog } from './entities/assignment-log.entity';
import { Vehiculo } from '../vehiculos/entidades/vehiculo.entity';
import { isVehicleAssignable } from '../vehiculos/domain/estado-vehiculo.rules';
import { TipoVehiculo } from '../vehiculos/entidades/tipo-vehiculo.entity';

type AssignmentRelations = {
  driver: Driver & { crew?: Crew | null };
  microrouteSchedule: MicrorouteSchedule & {
    microroute?: Microruta;
    schedule?: Schedule;
  };
  vehicle: Vehiculo;
};

type WorkOrderRelations = {
  driver: Driver & { crew?: (Crew & { members: CrewMember[] }) | null };
  microrouteSchedule: MicrorouteSchedule & {
    microroute: Microruta & {
      macroruta: { id: string; nombre: string; codigo: string };
    };
    schedule: Schedule;
  };
  vehicle: Vehiculo & { tipoVehiculo: TipoVehiculo };
};

interface AssignmentConflictRequest {
  assignmentId?: string;
  driverId: string;
  crewId: string | null;
  vehicleId: string;
  microrouteId: string;
  scheduledStartAt: Date;
  scheduledEndAt: Date;
}

@Injectable()
export class AsignacionesService {
  constructor(
    @InjectRepository(Assignment)
    private readonly assignmentRepository: Repository<Assignment>,
    @InjectRepository(AssignmentLog)
    private readonly assignmentLogRepository: Repository<AssignmentLog>,
    @InjectRepository(UserAccount)
    private readonly userAccountRepository: Repository<UserAccount>,
    private readonly dataSource: DataSource,
    private readonly staffAvailabilityService: StaffAvailabilityService,
    private readonly microrutasService: MicrorutasService,
    private readonly contextoAuditoria: ContextoAuditoriaService,
  ) {}

  async listar(query: ListAssignmentsQueryDto = {}) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from >= to) {
      throw new BadRequestException({
        details: [
          {
            field: 'to',
            reason: 'Debe ser posterior a from.',
          },
        ],
      });
    }

    const queryBuilder = this.assignmentRepository
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.driver', 'driver')
      .leftJoinAndSelect('driver.crew', 'crew')
      .leftJoinAndSelect('assignment.microrouteSchedule', 'microrouteSchedule')
      .leftJoinAndSelect('microrouteSchedule.microroute', 'microroute')
      .leftJoinAndSelect('microrouteSchedule.schedule', 'schedule')
      .leftJoinAndSelect('assignment.vehicle', 'vehicle');

    if (from) {
      queryBuilder.andWhere('assignment.scheduledEndAt > :from', { from });
    }
    if (to) {
      queryBuilder.andWhere('assignment.scheduledStartAt < :to', { to });
    }
    if (query.crewId) {
      queryBuilder.andWhere('crew.id = :crewId', { crewId: query.crewId });
    }
    if (query.driverId) {
      queryBuilder.andWhere('driver.id = :driverId', {
        driverId: query.driverId,
      });
    }
    if (query.assignmentStatus) {
      queryBuilder.andWhere('assignment.assignmentStatus = :assignmentStatus', {
        assignmentStatus: query.assignmentStatus,
      });
    }
    if (query.vehicleId) {
      queryBuilder.andWhere('vehicle.id = :vehicleId', {
        vehicleId: query.vehicleId,
      });
    }
    if (query.microrouteId) {
      queryBuilder.andWhere('microroute.id = :microrouteId', {
        microrouteId: query.microrouteId,
      });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const assignments = await queryBuilder
      .orderBy('assignment.scheduledStartAt', 'ASC')
      .addOrderBy('assignment.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return this.toResponses(assignments);
  }

  async crear(dto: CreateAssignmentDto, actorId: string, requestIp: string) {
    if (
      dto.assignmentStatus !== undefined &&
      dto.assignmentStatus !== AssignmentStatus.SCHEDULED
    ) {
      throw new BadRequestException({
        details: [
          {
            field: 'assignmentStatus',
            reason: 'Una asignación nueva debe iniciar en SCHEDULED.',
          },
        ],
      });
    }

    const scheduledStartAt = new Date(dto.scheduledStartAt);
    const scheduledEndAt = new Date(dto.scheduledEndAt);
    if (
      Number.isNaN(scheduledStartAt.getTime()) ||
      Number.isNaN(scheduledEndAt.getTime()) ||
      scheduledStartAt >= scheduledEndAt
    ) {
      throw new BadRequestException({
        details: [
          {
            field: 'scheduledEndAt',
            reason: 'Debe ser posterior a scheduledStartAt.',
          },
        ],
      });
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.contextoAuditoria.setAuditContext(
          manager,
          actorId,
          requestIp,
        );
        let resources = await this.loadResources(manager, dto);
        await this.lockResources(manager, dto, {
          scheduleId: resources.microrouteSchedule.schedule.id,
          microrouteId: resources.microrouteSchedule.microroute.id,
        });
        resources = await this.loadResources(manager, dto);
        this.assertResourcesAssignable(resources);
        this.assertScheduleMatch(resources, scheduledStartAt, scheduledEndAt);
        await this.staffAvailabilityService.assertAssignmentAvailable(
          manager,
          resources.driver.id,
          resources.driver.crewId,
          scheduledStartAt,
          scheduledEndAt,
        );

        const conflicts = await this.findConflicts(manager, {
          driverId: resources.driver.id,
          crewId: resources.driver.crewId,
          vehicleId: resources.vehicle.id,
          microrouteId: resources.microrouteSchedule.microroute.id,
          scheduledStartAt,
          scheduledEndAt,
        });
        this.throwIfConflicting(conflicts);

        const repository = manager.getRepository(Assignment);
        const assignment = await repository.save(
          repository.create({
            driver: { id: resources.driver.id },
            microrouteSchedule: { id: resources.microrouteSchedule.id },
            vehicle: { id: resources.vehicle.id },
            assignmentStatus: AssignmentStatus.SCHEDULED,
            scheduledStartAt,
            scheduledEndAt,
            startedAt: null,
            endedAt: null,
            isActive: true,
          }),
        );
        const saved = await this.loadAssignment(manager, assignment.id);
        return this.toResponse(saved, [], manager);
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }
  }

  async obtener(id: string, actor: AuthenticatedUser) {
    const assignment = await this.loadAssignment(this.dataSource.manager, id);
    this.assertDriverOwnsAssignment(assignment, actor);
    return this.toResponse(assignment);
  }

  async obtenerOrdenTrabajo(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<WorkOrderDTO> {
    const assignment = await this.assignmentRepository.findOne({
      where: { id },
      relations: {
        driver: { crew: { members: true } },
        microrouteSchedule: {
          microroute: { macroruta: true },
          schedule: true,
        },
        vehicle: { tipoVehiculo: true },
      },
    });

    if (!assignment) {
      throw new NotFoundException('La asignación no existe.');
    }

    const relations = assignment as Assignment & WorkOrderRelations;
    this.assertDriverOwnsAssignment(relations, actor);
    if (
      !assignment.isActive ||
      assignment.assignmentStatus === AssignmentStatus.CANCELLED
    ) {
      throw new ConflictException(
        'No se puede consultar la orden de una asignación cancelada o inactiva.',
      );
    }

    const driverAccount = await this.userAccountRepository.findOne({
      where: { id: relations.driver.userAccountId },
    });
    if (!driverAccount) {
      throw new NotFoundException('La cuenta del conductor no existe.');
    }

    const { microrouteSchedule } = relations;
    const { microroute, schedule } = microrouteSchedule;
    const crew = relations.driver.crew;
    const routeDetails = await this.microrutasService.obtenerContrato(
      microroute.id,
    );

    return {
      id: assignment.id,
      assignmentStatus: assignment.assignmentStatus,
      schedule: {
        date: this.toServiceDate(assignment.scheduledStartAt),
        dayOfWeek: microrouteSchedule.dayOfWeek,
        shift: {
          id: schedule.id,
          name: schedule.name,
          startTime: schedule.startTime,
          endTime: schedule.endTime,
        },
      },
      execution: {
        scheduledStartAt: this.toIsoString(assignment.scheduledStartAt),
        scheduledEndAt: this.toIsoString(assignment.scheduledEndAt),
        startedAt: assignment.startedAt
          ? this.toIsoString(assignment.startedAt)
          : null,
        endedAt: assignment.endedAt
          ? this.toIsoString(assignment.endedAt)
          : null,
      },
      driver: {
        id: relations.driver.id,
        fullName: `${driverAccount.firstName} ${driverAccount.lastName}`.trim(),
      },
      vehicle: {
        id: relations.vehicle.id,
        plate: relations.vehicle.placa.trim(),
        type: {
          id: relations.vehicle.tipoVehiculo.id,
          code: relations.vehicle.tipoVehiculo.codigo,
          name: relations.vehicle.tipoVehiculo.nombre,
        },
        capacityKg: relations.vehicle.capacidadKg,
        capacityYd3: relations.vehicle.capacidadYd3,
      },
      crew: crew
        ? {
            id: crew.id,
            name: crew.name,
            members: crew.members
              .filter((member) => member.isActive)
              .map((member) => ({
                id: member.id,
                fullName: member.fullName,
              })),
          }
        : null,
      route: {
        microrouteScheduleId: microrouteSchedule.id,
        id: microroute.id,
        name: microroute.nombre,
        code: microroute.codigo,
        macroRouteId: microroute.macroruta.id,
        macroRouteName: microroute.macroruta.nombre,
        macroRouteCode: microroute.macroruta.codigo,
        geometry: routeDetails.geom,
        neighborhoods: routeDetails.neighborhoods,
      },
    };
  }

  async obtenerMias(actor: AuthenticatedUser, query: MyAssignmentsQueryDto) {
    const queryBuilder = this.assignmentRepository
      .createQueryBuilder('assignment')
      .innerJoinAndSelect('assignment.driver', 'driver')
      .leftJoinAndSelect('driver.crew', 'crew')
      .leftJoinAndSelect('assignment.microrouteSchedule', 'microrouteSchedule')
      .leftJoinAndSelect('microrouteSchedule.microroute', 'microroute')
      .leftJoinAndSelect('microrouteSchedule.schedule', 'schedule')
      .leftJoinAndSelect('assignment.vehicle', 'vehicle')
      .where('driver.userAccountId = :actorId', { actorId: actor.id })
      .andWhere('driver.isActive = true')
      .andWhere('assignment.isActive = true');

    if (query.date) {
      const start = new Date(`${query.date}T00:00:00-05:00`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      queryBuilder
        .andWhere('assignment.scheduledStartAt >= :start', { start })
        .andWhere('assignment.scheduledStartAt < :end', { end });
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const assignments = await queryBuilder
      .orderBy('assignment.scheduledStartAt', 'ASC')
      .addOrderBy('assignment.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    return this.toResponses(assignments);
  }

  async actualizar(
    id: string,
    dto: UpdateAssignmentDto,
    actorId: string,
    requestIp: string,
  ) {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException({
        details: [
          {
            field: 'body',
            reason: 'Debe enviar al menos un campo para actualizar.',
          },
        ],
      });
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.contextoAuditoria.setAuditContext(
          manager,
          actorId,
          requestIp,
        );
        const repository = manager.getRepository(Assignment);
        const snapshot = await this.findAssignment(repository, id);
        await this.lockResources(
          manager,
          {
            driverId: snapshot.driver.id,
            vehicleId: snapshot.vehicle.id,
            microrouteScheduleId: snapshot.microrouteSchedule.id,
          },
          {
            scheduleId: snapshot.microrouteSchedule.schedule.id,
            microrouteId: snapshot.microrouteSchedule.microroute.id,
          },
        );
        const assignment = await this.findAssignment(repository, id, true);

        if (dto.assignmentStatus !== undefined) {
          assertAssignmentStatusTransition(
            assignment.assignmentStatus,
            dto.assignmentStatus,
          );
          assignment.assignmentStatus = dto.assignmentStatus;
        }
        if (dto.startedAt !== undefined) {
          assignment.startedAt =
            dto.startedAt === null ? null : new Date(dto.startedAt);
        }
        if (dto.endedAt !== undefined) {
          assignment.endedAt =
            dto.endedAt === null ? null : new Date(dto.endedAt);
        }
        if (dto.isActive !== undefined) {
          assignment.isActive = dto.isActive;
        }
        this.assertActualTimeRange(assignment);

        let responseConflicts: AssignmentConflict[] = [];
        if (
          isResourceReserving(assignment.assignmentStatus, assignment.isActive)
        ) {
          const resources = await this.loadResources(manager, {
            driverId: assignment.driver.id,
            microrouteScheduleId: assignment.microrouteSchedule.id,
            vehicleId: assignment.vehicle.id,
          });
          this.assertResourcesAssignable(resources);
          this.assertScheduleMatch(
            resources,
            assignment.scheduledStartAt,
            assignment.scheduledEndAt,
          );
          const conflicts = await this.findConflicts(manager, {
            assignmentId: assignment.id,
            driverId: resources.driver.id,
            crewId: resources.driver.crewId,
            vehicleId: resources.vehicle.id,
            microrouteId: resources.microrouteSchedule.microroute.id,
            scheduledStartAt: assignment.scheduledStartAt,
            scheduledEndAt: assignment.scheduledEndAt,
          });
          this.throwIfConflicting(conflicts);
          responseConflicts = conflicts.codes;
        }

        const saved = await repository.save(assignment);
        const updated = await this.loadAssignment(manager, saved.id);
        return this.toResponse(updated, responseConflicts, manager);
      });
    } catch (error) {
      this.mapDatabaseError(error);
      throw error;
    }
  }

  async obtenerHistorial(assignmentId: string) {
    await this.loadAssignment(this.dataSource.manager, assignmentId);
    const logs = await this.assignmentLogRepository.find({
      where: { entityId: assignmentId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });

    return logs.map((log) => ({
      id: log.id,
      entityId: log.entityId,
      actorId: log.actorId,
      action: log.action,
      old: log.old,
      new: log.new,
      requestIp: log.requestIp,
      createdAt: this.toIsoString(log.createdAt),
    }));
  }

  private async loadResources(
    manager: EntityManager,
    ids: Pick<
      CreateAssignmentDto,
      'driverId' | 'microrouteScheduleId' | 'vehicleId'
    >,
  ) {
    const [driver, microrouteSchedule, vehicle] = await Promise.all([
      manager.getRepository(Driver).findOne({
        where: { id: ids.driverId },
        relations: { crew: true },
      }),
      manager.getRepository(MicrorouteSchedule).findOne({
        where: { id: ids.microrouteScheduleId },
        relations: { schedule: true, microroute: true },
      }),
      manager.getRepository(Vehiculo).findOne({
        where: { id: ids.vehicleId },
      }),
    ]);

    if (!driver) throw new NotFoundException('El conductor no existe.');
    if (!microrouteSchedule) {
      throw new NotFoundException('La programación de microruta no existe.');
    }
    if (!vehicle) throw new NotFoundException('El vehículo no existe.');

    return { driver, microrouteSchedule, vehicle };
  }

  private async lockResources(
    manager: EntityManager,
    ids: Pick<
      CreateAssignmentDto,
      'driverId' | 'microrouteScheduleId' | 'vehicleId'
    >,
    routeIds: { scheduleId: string; microrouteId: string },
  ): Promise<void> {
    await manager.query('SELECT id FROM vehicle WHERE id = $1 FOR UPDATE', [
      ids.vehicleId,
    ]);
    const drivers: { id: string; crew_id: string | null }[] =
      await manager.query(
        'SELECT id, crew_id FROM driver WHERE id = $1 FOR UPDATE',
        [ids.driverId],
      );
    const crewId = drivers[0]?.crew_id ?? null;
    if (crewId) {
      await manager.query('SELECT id FROM crew WHERE id = $1 FOR UPDATE', [
        crewId,
      ]);
      await manager.query(
        'SELECT id FROM crew_member WHERE crew_id = $1 AND is_active = TRUE ORDER BY id FOR UPDATE',
        [crewId],
      );
    }
    await manager.query(
      'SELECT id FROM microroute_schedule WHERE id = $1 FOR UPDATE',
      [ids.microrouteScheduleId],
    );
    await manager.query('SELECT id FROM schedule WHERE id = $1 FOR UPDATE', [
      routeIds.scheduleId,
    ]);
    await manager.query('SELECT id FROM microroute WHERE id = $1 FOR UPDATE', [
      routeIds.microrouteId,
    ]);
  }

  private assertResourcesAssignable(resources: {
    driver: Driver & { crew?: Crew | null };
    microrouteSchedule: MicrorouteSchedule & {
      microroute?: Microruta;
      schedule?: Schedule;
    };
    vehicle: Vehiculo;
  }): void {
    if (!resources.driver.isActive || resources.driver.endedAt !== null) {
      throw new ConflictException({
        details: [
          {
            field: 'driverId',
            reason: 'El conductor no está activo.',
          },
        ],
      });
    }
    if (
      resources.driver.crewId &&
      (!resources.driver.crew || !resources.driver.crew.isActive)
    ) {
      throw new ConflictException({
        details: [
          {
            field: 'driverId',
            reason: 'La cuadrilla asociada al conductor no está activa.',
          },
        ],
      });
    }
    if (
      !isVehicleAssignable({
        activo: resources.vehicle.activo,
        estado: resources.vehicle.estado,
      })
    ) {
      throw new ConflictException({
        details: [
          {
            field: 'vehicleId',
            reason: 'El vehículo debe estar activo y disponible.',
          },
        ],
      });
    }
    if (
      !resources.microrouteSchedule.isActive ||
      !resources.microrouteSchedule.schedule?.isActive ||
      !resources.microrouteSchedule.microroute?.activo
    ) {
      throw new ConflictException({
        details: [
          {
            field: 'microrouteScheduleId',
            reason: 'La programación y la microruta deben estar activas.',
          },
        ],
      });
    }
  }

  private assertScheduleMatch(
    resources: {
      microrouteSchedule: MicrorouteSchedule & {
        microroute?: Microruta;
        schedule?: Schedule;
      };
    },
    scheduledStartAt: Date,
    scheduledEndAt: Date,
  ): void {
    const schedule = resources.microrouteSchedule.schedule;
    if (!schedule) {
      throw new NotFoundException('El horario de ruta no existe.');
    }
    assertAssignmentMatchesSchedule({
      scheduledStartAt,
      scheduledEndAt,
      dayOfWeek: resources.microrouteSchedule.dayOfWeek,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
    });
  }

  private async findConflicts(
    manager: EntityManager,
    candidate: AssignmentConflictRequest,
  ): Promise<{ codes: AssignmentConflict[] }> {
    const queryBuilder = manager
      .getRepository(Assignment)
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.driver', 'driver')
      .leftJoinAndSelect('driver.crew', 'crew')
      .leftJoinAndSelect('assignment.microrouteSchedule', 'microrouteSchedule')
      .leftJoinAndSelect('microrouteSchedule.microroute', 'microroute')
      .leftJoinAndSelect('assignment.vehicle', 'vehicle')
      .where('assignment.isActive = true')
      .andWhere('assignment.assignmentStatus IN (:...statuses)', {
        statuses: RESOURCE_RESERVING_STATUSES,
      })
      .andWhere('assignment.scheduledStartAt < :endAt', {
        endAt: candidate.scheduledEndAt,
      })
      .andWhere('assignment.scheduledEndAt > :startAt', {
        startAt: candidate.scheduledStartAt,
      });

    if (candidate.assignmentId) {
      queryBuilder.andWhere('assignment.id != :assignmentId', {
        assignmentId: candidate.assignmentId,
      });
    }

    queryBuilder.andWhere(
      new Brackets((where) => {
        where
          .where('driver.id = :driverId', { driverId: candidate.driverId })
          .orWhere('vehicle.id = :vehicleId', {
            vehicleId: candidate.vehicleId,
          });
        if (candidate.crewId) {
          where.orWhere('crew.id = :crewId', { crewId: candidate.crewId });
        }
        where.orWhere('microroute.id = :microrouteId', {
          microrouteId: candidate.microrouteId,
        });
      }),
    );

    const assignments = await queryBuilder.getMany();
    const codes = getAssignmentConflicts(
      candidate,
      assignments.map((item) => ({
        driverId: item.driver.id,
        crewId: item.driver.crewId,
        vehicleId: item.vehicle.id,
        microrouteId: (item as Assignment & AssignmentRelations)
          .microrouteSchedule.microroute!.id,
      })),
    );
    return { codes };
  }

  private throwIfConflicting(conflicts: { codes: AssignmentConflict[] }): void {
    if (conflicts.codes.length === 0) return;
    throw new ConflictException({
      details: [
        {
          field: 'resources',
          reason: `Solapamiento detectado: ${conflicts.codes.join(', ')}.`,
        },
      ],
    });
  }

  /**
   * Nombres de las cuentas de los conductores, en una sola consulta. Así el
   * jefe de operaciones ve a quién está asignado cada recorrido sin `GET /users`.
   */
  private async driverNames(
    userAccountIds: string[],
    manager?: EntityManager,
  ): Promise<Map<string, string>> {
    const ids = [...new Set(userAccountIds)];
    if (ids.length === 0) return new Map();
    const repository =
      manager?.getRepository(UserAccount) ?? this.userAccountRepository;
    const accounts = await repository.find({
      where: { id: In(ids) },
      select: { id: true, firstName: true, lastName: true },
    });
    return new Map(
      accounts.map((account) => [
        account.id,
        `${account.firstName} ${account.lastName}`.trim(),
      ]),
    );
  }

  private async toResponse(
    assignment: Assignment,
    knownConflicts?: AssignmentConflict[],
    manager?: EntityManager,
    knownNames?: Map<string, string>,
  ) {
    const relations = assignment as Assignment & AssignmentRelations;
    const names =
      knownNames ??
      (await this.driverNames([relations.driver.userAccountId], manager));
    const conflicts =
      knownConflicts ??
      (isResourceReserving(assignment.assignmentStatus, assignment.isActive)
        ? (
            await this.findConflicts(this.dataSource.manager, {
              assignmentId: assignment.id,
              driverId: relations.driver.id,
              crewId: relations.driver.crewId,
              vehicleId: relations.vehicle.id,
              microrouteId: relations.microrouteSchedule.microroute!.id,
              scheduledStartAt: assignment.scheduledStartAt,
              scheduledEndAt: assignment.scheduledEndAt,
            })
          ).codes
        : []);
    const crew = relations.driver.crew;
    const microroute = relations.microrouteSchedule.microroute;

    return {
      id: assignment.id,
      driverId: relations.driver.id,
      driver: {
        id: relations.driver.id,
        fullName: names.get(relations.driver.userAccountId) ?? null,
      },
      microrouteScheduleId: relations.microrouteSchedule.id,
      vehicleId: relations.vehicle.id,
      assignmentStatus: assignment.assignmentStatus,
      scheduledStartAt: this.toIsoString(assignment.scheduledStartAt),
      scheduledEndAt: this.toIsoString(assignment.scheduledEndAt),
      startedAt: assignment.startedAt
        ? this.toIsoString(assignment.startedAt)
        : null,
      endedAt: assignment.endedAt ? this.toIsoString(assignment.endedAt) : null,
      isActive: assignment.isActive,
      ...(crew
        ? {
            crew: {
              id: crew.id,
              name: crew.name,
            },
          }
        : {}),
      ...(microroute
        ? {
            microroute: {
              id: microroute.id,
              name: microroute.nombre,
            },
          }
        : {}),
      vehicle: {
        id: relations.vehicle.id,
        plate: relations.vehicle.placa.trim(),
      },
      conflicts,
    };
  }

  private async toResponses(assignments: Assignment[]) {
    const reservingAssignments = assignments.filter((assignment) =>
      isResourceReserving(assignment.assignmentStatus, assignment.isActive),
    ) as (Assignment & AssignmentRelations)[];
    const conflictsByAssignment = new Map<string, AssignmentConflict[]>(
      assignments.map((assignment) => [assignment.id, []]),
    );

    if (reservingAssignments.length > 0) {
      const driverIds = [
        ...new Set(reservingAssignments.map(({ driver }) => driver.id)),
      ];
      const crewIds = [
        ...new Set(
          reservingAssignments
            .map(({ driver }) => driver.crewId)
            .filter((crewId): crewId is string => crewId !== null),
        ),
      ];
      const vehicleIds = [
        ...new Set(reservingAssignments.map(({ vehicle }) => vehicle.id)),
      ];
      const microrouteIds = [
        ...new Set(
          reservingAssignments.map(
            ({ microrouteSchedule }) => microrouteSchedule.microroute!.id,
          ),
        ),
      ];
      const startAt = reservingAssignments.reduce(
        (earliest, { scheduledStartAt }) =>
          scheduledStartAt < earliest ? scheduledStartAt : earliest,
        reservingAssignments[0].scheduledStartAt,
      );
      const endAt = reservingAssignments.reduce(
        (latest, { scheduledEndAt }) =>
          scheduledEndAt > latest ? scheduledEndAt : latest,
        reservingAssignments[0].scheduledEndAt,
      );

      const queryBuilder = this.dataSource.manager
        .getRepository(Assignment)
        .createQueryBuilder('assignment')
        .leftJoinAndSelect('assignment.driver', 'driver')
        .leftJoinAndSelect('driver.crew', 'crew')
        .leftJoinAndSelect(
          'assignment.microrouteSchedule',
          'microrouteSchedule',
        )
        .leftJoinAndSelect('microrouteSchedule.microroute', 'microroute')
        .leftJoinAndSelect('assignment.vehicle', 'vehicle')
        .where('assignment.isActive = true')
        .andWhere('assignment.assignmentStatus IN (:...statuses)', {
          statuses: RESOURCE_RESERVING_STATUSES,
        })
        .andWhere('assignment.scheduledStartAt < :endAt', { endAt })
        .andWhere('assignment.scheduledEndAt > :startAt', { startAt })
        .andWhere(
          new Brackets((where) => {
            where
              .where('driver.id IN (:...driverIds)', { driverIds })
              .orWhere('vehicle.id IN (:...vehicleIds)', { vehicleIds })
              .orWhere('microroute.id IN (:...microrouteIds)', {
                microrouteIds,
              });
            if (crewIds.length > 0) {
              where.orWhere('crew.id IN (:...crewIds)', { crewIds });
            }
          }),
        );
      const existingAssignments = await queryBuilder.getMany();
      const assignmentsByDriverId = new Map<string, Assignment[]>();
      const assignmentsByCrewId = new Map<string, Assignment[]>();
      const assignmentsByVehicleId = new Map<string, Assignment[]>();
      const assignmentsByMicrorouteId = new Map<string, Assignment[]>();
      const addToIndex = (
        index: Map<string, Assignment[]>,
        id: string | null,
        assignment: Assignment,
      ) => {
        if (id === null) return;
        const matchingAssignments = index.get(id) ?? [];
        matchingAssignments.push(assignment);
        index.set(id, matchingAssignments);
      };

      for (const existing of existingAssignments) {
        const relations = existing as Assignment & AssignmentRelations;
        addToIndex(assignmentsByDriverId, relations.driver.id, existing);
        addToIndex(assignmentsByCrewId, relations.driver.crewId, existing);
        addToIndex(assignmentsByVehicleId, relations.vehicle.id, existing);
        addToIndex(
          assignmentsByMicrorouteId,
          relations.microrouteSchedule.microroute!.id,
          existing,
        );
      }

      for (const candidate of reservingAssignments) {
        const relatedAssignments = new Set<Assignment>([
          ...(assignmentsByDriverId.get(candidate.driver.id) ?? []),
          ...(assignmentsByVehicleId.get(candidate.vehicle.id) ?? []),
          ...(assignmentsByMicrorouteId.get(
            candidate.microrouteSchedule.microroute!.id,
          ) ?? []),
          ...(candidate.driver.crewId
            ? (assignmentsByCrewId.get(candidate.driver.crewId) ?? [])
            : []),
        ]);
        const conflicts = [...relatedAssignments].filter(
          (existing) =>
            existing.id !== candidate.id &&
            intervalsOverlap(
              candidate.scheduledStartAt,
              candidate.scheduledEndAt,
              existing.scheduledStartAt,
              existing.scheduledEndAt,
            ),
        );

        conflictsByAssignment.set(
          candidate.id,
          getAssignmentConflicts(
            {
              driverId: candidate.driver.id,
              crewId: candidate.driver.crewId,
              vehicleId: candidate.vehicle.id,
              microrouteId: candidate.microrouteSchedule.microroute!.id,
            },
            conflicts.map((existing) => {
              const relations = existing as Assignment & AssignmentRelations;
              return {
                driverId: relations.driver.id,
                crewId: relations.driver.crewId,
                vehicleId: relations.vehicle.id,
                microrouteId: relations.microrouteSchedule.microroute!.id,
              };
            }),
          ),
        );
      }
    }

    const names = await this.driverNames(
      assignments.map(
        (assignment) =>
          (assignment as Assignment & AssignmentRelations).driver.userAccountId,
      ),
    );
    return Promise.all(
      assignments.map((assignment) =>
        this.toResponse(
          assignment,
          conflictsByAssignment.get(assignment.id) ?? [],
          undefined,
          names,
        ),
      ),
    );
  }

  private async loadAssignment(
    manager: EntityManager,
    id: string,
  ): Promise<Assignment & AssignmentRelations> {
    return this.findAssignment(manager.getRepository(Assignment), id);
  }


  private async findAssignment(
    repository: Repository<Assignment>,
    id: string,
    lock = false,
  ): Promise<Assignment & AssignmentRelations> {
    // Bloquear únicamente la fila principal.
    if (lock) {
      const lockedAssignment = await repository
        .createQueryBuilder('assignment')
        .setLock('pessimistic_write')
        .where('assignment.id = :id', { id })
        .getOne();

      if (!lockedAssignment) {
        throw new NotFoundException('La asignación no existe.');
      }
    }

    // Cargar las relaciones sin aplicarles bloqueo.
    const assignment = await repository.findOne({
      where: { id },
      relations: {
        driver: { crew: true },
        microrouteSchedule: {
          microroute: true,
          schedule: true,
        },
        vehicle: true,
      },
      ...(lock
        ? {
            lock: {
              mode: 'pessimistic_write' as const,
              tables: ['assignment'],
            },
          }
        : {}),
    });

    if (!assignment) {
      throw new NotFoundException('La asignación no existe.');
    }

    return assignment as Assignment & AssignmentRelations;
  }



  private assertDriverOwnsAssignment(
    assignment: Assignment & AssignmentRelations,
    actor: AuthenticatedUser,
  ): void {
    const privileged =
      actor.roles.includes(roles.ADMIN) || actor.roles.includes(roles.OPERATOR);
    if (
      !privileged &&
      actor.roles.includes(roles.DRIVER) &&
      assignment.driver.userAccountId !== actor.id
    ) {
      throw new NotFoundException('La asignación no existe.');
    }
  }

  private assertActualTimeRange(assignment: Assignment): void {
    if (
      assignment.endedAt !== null &&
      (assignment.startedAt === null ||
        assignment.endedAt < assignment.startedAt)
    ) {
      throw new BadRequestException({
        details: [
          {
            field: 'endedAt',
            reason:
              'Debe existir startedAt y endedAt debe ser igual o posterior.',
          },
        ],
      });
    }
  }

  private toIsoString(value: Date | string): string {
    return value instanceof Date
      ? value.toISOString()
      : new Date(value).toISOString();
  }

  private toServiceDate(value: Date | string): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(value instanceof Date ? value : new Date(value));
    const values = Object.fromEntries(
      parts.map(({ type, value: partValue }) => [type, partValue]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  }

  private mapDatabaseError(error: unknown): void {
    if (!(error instanceof QueryFailedError)) return;
    const driverError = error.driverError as {
      code?: string;
      constraint?: string;
    };

    if (driverError.code === '23505') {
      throw new ConflictException({
        details: [
          {
            field: 'resources',
            reason: 'La asignación entra en conflicto con una existente.',
          },
        ],
      });
    }
    if (driverError.code === '23503') {
      throw new NotFoundException(
        'Uno de los recursos de la asignación ya no existe.',
      );
    }
    if (driverError.code === '23514') {
      throw new BadRequestException({
        details: [
          {
            field:
              driverError.constraint === 'ck_assignment_actual_range'
                ? 'endedAt'
                : 'scheduledEndAt',
            reason: 'El rango de fechas no cumple las restricciones.',
          },
        ],
      });
    }
  }
}
