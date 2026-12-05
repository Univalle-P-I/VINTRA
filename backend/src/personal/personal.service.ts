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

  async createDriver(dto: CreateDriverDto): Promise<Driver> {
    const driver = this.driverRepository.create({
      userAccountId: dto.userAccountId,
      crewId: dto.crewId ?? null,
      ...(dto.startedAt
        ? { startedAt: parseIsoDateTime(dto.startedAt, 'startedAt') }
        : {}),
    });
    const saved = await this.saveDriver(driver);
    return this.findDriver(saved.id);
  }

  findDrivers(query: ListDriversQueryDto): Promise<Driver[]> {
    const where: FindOptionsWhere<Driver> = { isActive: query.isActive ?? true };
    if (query.crewId) {
      where.crewId = query.crewId;
    }
    return this.driverRepository.find({
      where,
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  async findDriver(id: string): Promise<Driver> {
    const driver = await this.driverRepository.findOneBy({ id });
    if (!driver) {
      throw new NotFoundException('El conductor no existe.');
    }
    return driver;
  }

  async updateDriver(id: string, dto: UpdateDriverDto): Promise<Driver> {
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

  deactivateDriver(id: string): Promise<Driver> {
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
