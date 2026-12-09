import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import { createApiValidationException } from '../common/exceptions/api-validation.exception';
import { translateDatabaseError } from './database-errors';
import type { CreateCrewMemberDto } from './dto/create-crew-member.dto';
import type { CreateDriverDto } from './dto/create-driver.dto';
import type { ListCrewMembersQueryDto } from './dto/list-crew-members-query.dto';
import type { ListDriversQueryDto } from './dto/list-drivers-query.dto';
import type { UpdateCrewMemberDto } from './dto/update-crew-member.dto';
import type { UpdateDriverDto } from './dto/update-driver.dto';
import { CrewMember } from './entities/crew-member.entity';
import { Driver } from './entities/driver.entity';
import { parseIsoDateTime } from './validators/is-iso-date-time-with-zone';

/** Conductor con el nombre de su cuenta (`null` si la cuenta no se encuentra). */
export type DriverWithName = Driver & { fullName: string | null };

/**
 * CRUD de conductores y miembros de cuadrilla (VIN-024, #76).
 *
 * La baja es lógica (`is_active = false`) y se revierte con `isActive: true`.
 * La disponibilidad de conductores e integrantes se gestiona en
 * StaffAvailabilityService.
 */
@Injectable()
export class PersonalService {
  constructor(
    @InjectRepository(Driver)
    protected readonly driverRepository: Repository<Driver>,
    @InjectRepository(CrewMember)
    protected readonly crewMemberRepository: Repository<CrewMember>,
  ) {}

  // ---------------------------------------------------------------- conductores

  /**
   * Registra el conductor de una cuenta. La cuenta debe existir, tener el
   * perfil DRIVER activo y no tener ya una fila en `driver` (activa o no); el
   * candado sobre la cuenta evita que dos registros simultáneos la dupliquen.
   */
  async createDriver(dto: CreateDriverDto): Promise<DriverWithName> {
    const startedAt = dto.startedAt
      ? parseIsoDateTime(dto.startedAt, 'startedAt')
      : undefined;
    const saved = await this.driverRepository.manager.transaction(
      async (manager) => {
        await this.assertAccountCanDrive(manager, dto.userAccountId);
        const repository = manager.getRepository(Driver);
        const existing = await repository.findOne({
          where: { userAccountId: dto.userAccountId },
        });
        if (existing) {
          throw new ConflictException({
            details: [
              {
                field: 'userAccountId',
                reason: existing.isActive
                  ? 'La cuenta ya está registrada como conductor.'
                  : 'La cuenta ya tiene un conductor inactivo; actívalo en lugar de registrar otro.',
              },
            ],
          });
        }
        const driver = repository.create({
          userAccountId: dto.userAccountId,
          crewId: dto.crewId ?? null,
          ...(startedAt ? { startedAt } : {}),
        });
        return this.saveDriver(driver, repository);
      },
    );
    return this.findDriver(saved.id);
  }

  private async assertAccountCanDrive(
    manager: EntityManager,
    userAccountId: string,
  ): Promise<void> {
    const rows = await manager.query<
      Array<{ id: string; is_driver: boolean }>
    >(
      `SELECT account.id,
              EXISTS (
                SELECT 1 FROM profile
                WHERE profile.user_account_id = account.id
                  AND profile.user_role = 'DRIVER'
                  AND profile.is_active = true
              ) AS is_driver
       FROM user_account AS account
       WHERE account.id = $1
       FOR UPDATE OF account`,
      [userAccountId],
    );
    const account = rows?.[0];
    const fail = (reason: string) =>
      createApiValidationException([{ field: 'userAccountId', reason }], reason);
    if (!account) throw fail('La cuenta de usuario indicada no existe.');
    if (!account.is_driver) {
      throw fail('La cuenta no tiene el rol Conductor activo.');
    }
  }

  async findDrivers(query: ListDriversQueryDto): Promise<DriverWithName[]> {
    const where: FindOptionsWhere<Driver> = { isActive: query.isActive ?? true };
    if (query.crewId) {
      where.crewId = query.crewId;
    }
    const drivers = await this.driverRepository.find({
      where,
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return this.withNames(drivers);
  }

  async findDriver(id: string): Promise<DriverWithName> {
    const driver = await this.driverRepository.findOneBy({ id });
    if (!driver) {
      throw new NotFoundException('El conductor no existe.');
    }
    const [named] = await this.withNames([driver]);
    return named;
  }

  /**
   * Agrega el nombre de la cuenta de cada conductor. Así el jefe de
   * operaciones, que no puede consultar `GET /users`, ve a quién asigna.
   */
  private async withNames(drivers: Driver[]): Promise<DriverWithName[]> {
    if (drivers.length === 0) return [];
    const ids = [...new Set(drivers.map((driver) => driver.userAccountId))];
    const rows = await this.driverRepository.manager.query<
      Array<{ id: string; first_name: string; last_name: string }>
    >(
      'SELECT id, first_name, last_name FROM user_account WHERE id = ANY($1::uuid[])',
      [ids],
    );
    const names = new Map(
      (rows ?? []).map((row) => [row.id, `${row.first_name} ${row.last_name}`.trim()]),
    );
    return drivers.map((driver) => ({
      ...driver,
      fullName: names.get(driver.userAccountId) ?? null,
    }));
  }

  async updateDriver(id: string, dto: UpdateDriverDto): Promise<DriverWithName> {
    await this.driverRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Driver);
      const driver = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!driver) {
        throw new NotFoundException('El conductor no existe.');
      }
      if (dto.crewId !== undefined) {
        driver.crewId = dto.crewId;
      }
      if (dto.startedAt !== undefined) {
        driver.startedAt = parseIsoDateTime(dto.startedAt, 'startedAt');
      }
      if (dto.endedAt !== undefined) {
        driver.endedAt =
          dto.endedAt === null
            ? null
            : parseIsoDateTime(dto.endedAt, 'endedAt');
      }
      if (dto.isActive !== undefined) {
        driver.isActive = dto.isActive;
      }
      if (driver.endedAt && driver.endedAt < driver.startedAt) {
        const reason = 'La fecha de fin no puede ser anterior a la de inicio.';
        throw createApiValidationException(
          [{ field: 'endedAt', reason }],
          reason,
        );
      }
      await this.saveDriver(driver, repository);
    });
    return this.findDriver(id);
  }

  deactivateDriver(id: string): Promise<DriverWithName> {
    return this.updateDriver(id, { isActive: false });
  }

  private async saveDriver(
    driver: Driver,
    repository = this.driverRepository,
  ): Promise<Driver> {
    try {
      return await repository.save(driver);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  // ------------------------------------------------------- miembros de cuadrilla

  async createCrewMember(dto: CreateCrewMemberDto): Promise<CrewMember> {
    const member = this.crewMemberRepository.create({
      fullName: dto.fullName,
      crewId: dto.crewId ?? null,
    });
    const saved = await this.crewMemberRepository.manager.transaction(
      async (manager) => {
        if (member.crewId) {
          await this.lockCrews(manager, member.crewId);
        }
        return this.saveCrewMember(
          member,
          manager.getRepository(CrewMember),
        );
      },
    );
    return this.findCrewMember(saved.id);
  }

  findCrewMembers(query: ListCrewMembersQueryDto): Promise<CrewMember[]> {
    const where: FindOptionsWhere<CrewMember> = {
      isActive: query.isActive ?? true,
    };
    if (query.crewId) {
      where.crewId = query.crewId;
    }
    return this.crewMemberRepository.find({
      where,
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async findCrewMember(id: string): Promise<CrewMember> {
    const member = await this.crewMemberRepository.findOneBy({ id });
    if (!member) {
      throw new NotFoundException('El miembro de cuadrilla no existe.');
    }
    return member;
  }

  async updateCrewMember(
    id: string,
    dto: UpdateCrewMemberDto,
  ): Promise<CrewMember> {
    const initial = await this.findCrewMember(id);
    await this.crewMemberRepository.manager.transaction(async (manager) => {
      const targetCrewId =
        dto.crewId !== undefined ? dto.crewId : initial.crewId;
      await this.lockCrews(manager, initial.crewId, targetCrewId);
      const repository = manager.getRepository(CrewMember);
      const member = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!member) {
        throw new NotFoundException('El miembro de cuadrilla no existe.');
      }
      if (member.crewId !== initial.crewId) {
        throw new ConflictException({
          details: [
            {
              field: 'crewId',
              reason:
                'La cuadrilla del integrante cambió; vuelve a consultar e intenta de nuevo.',
            },
          ],
        });
      }
      if (dto.fullName !== undefined) {
        member.fullName = dto.fullName;
      }
      if (dto.crewId !== undefined) {
        member.crewId = dto.crewId;
      }
      if (dto.isActive !== undefined) {
        member.isActive = dto.isActive;
      }
      await this.saveCrewMember(member, repository);
    });
    return this.findCrewMember(id);
  }

  deactivateCrewMember(id: string): Promise<CrewMember> {
    return this.updateCrewMember(id, { isActive: false });
  }

  private async saveCrewMember(
    member: CrewMember,
    repository = this.crewMemberRepository,
  ): Promise<CrewMember> {
    try {
      return await repository.save(member);
    } catch (error) {
      throw translateDatabaseError(error);
    }
  }

  private async lockCrews(
    manager: EntityManager,
    ...crewIds: (string | null)[]
  ): Promise<void> {
    const uniqueCrewIds = [
      ...new Set(crewIds.filter((crewId): crewId is string => crewId !== null)),
    ].sort((a, b) => a.localeCompare(b));
    for (const crewId of uniqueCrewIds) {
      await manager.query('SELECT id FROM crew WHERE id = $1 FOR UPDATE', [
        crewId,
      ]);
    }
  }
}
