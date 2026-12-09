import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ContextoAuditoriaService } from '../common/contexto-auditoria.service';
import { roles } from '../common/enums/roles.enum';
import { TipoVehiculo } from './entidades/tipo-vehiculo.entity';
import { EstadoVehiculo, Vehiculo } from './entidades/vehiculo.entity';
import { VehiculosService } from './vehiculos.service';

function copyEntity<T extends object>(entity: T, overrides: Partial<T> = {}): T {
  return Object.assign(
    Object.create(Object.getPrototypeOf(entity)),
    entity,
    overrides,
  ) as T;
}

describe('VehiculosService', () => {
  let service: VehiculosService;
  const tipoMock: TipoVehiculo = { id: '00000000-0000-4000-8000-000000000001', codigo: 'COMP', nombre: 'Compactador', activo: true, creadoEn: new Date('2026-11-21T00:00:00.000Z') };
  let vehiculoMock: Vehiculo;
  const tipoRepoMock = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn((value: Partial<TipoVehiculo>) =>
      copyEntity(tipoMock, value),
    ),
    save: jest.fn(async (value: TipoVehiculo) => copyEntity(value)),
  };
  const vehiculoRepoMock = {
    findOne: jest.fn(),
    create: jest.fn((value: Partial<Vehiculo>) =>
      copyEntity(vehiculoMock, value),
    ),
    save: jest.fn(async (value: Vehiculo) => copyEntity(value)),
    createQueryBuilder: jest.fn(),
  };
  const managerQueryMock = jest.fn(async () => []);
  const dataSourceMock = { transaction: jest.fn(async (cb: (m: any) => any) => cb({ getRepository: (e: unknown) => (e === TipoVehiculo ? tipoRepoMock : vehiculoRepoMock), query: managerQueryMock })) };

  beforeEach(async () => {
    jest.clearAllMocks();
    vehiculoMock = { id: '11111111-1111-4111-8111-111111111111', tipoVehiculo: tipoMock, estado: EstadoVehiculo.DISPONIBLE, motivoInhabilitacion: null, placa: 'ABC123', capacidadKg: '8500', capacidadYd3: '16.5', activo: true, actualizadoEn: new Date('2026-11-21T00:00:00.000Z'), creadoEn: new Date('2026-11-21T00:00:00.000Z') };
    const mod = await Test.createTestingModule({ providers: [VehiculosService, ContextoAuditoriaService, { provide: getRepositoryToken(TipoVehiculo), useValue: tipoRepoMock }, { provide: getRepositoryToken(Vehiculo), useValue: vehiculoRepoMock }, { provide: DataSource, useValue: dataSourceMock }] }).compile();
    service = mod.get(VehiculosService);
  });

  it('gestiona tipos y contexto de auditoria', async () => {
    expect(service.listarEstados().length).toBeGreaterThanOrEqual(4);
    tipoRepoMock.find.mockResolvedValue([tipoMock]);
    await expect(service.listarTipos()).resolves.toEqual([tipoMock]);
    await expect(service.listarTipos(false)).resolves.toEqual([tipoMock]);
    expect(tipoRepoMock.find).toHaveBeenLastCalledWith({
      where: { activo: false },
      order: { nombre: 'ASC' },
    });
    expect((await service.crearTipo({ code: 'COMP', name: 'Compactador' }, 'u1', '127.0.0.1')).codigo).toBe('COMP');
    expect(managerQueryMock).toHaveBeenCalledWith(`SELECT set_config('app.current_user_id', $1, true)`, ['u1']);
    tipoRepoMock.save.mockRejectedValueOnce({ code: '23505' });
    await expect(service.crearTipo({ code: 'COMP', name: 'Dup' }, 'u1', '')).rejects.toThrow(ConflictException);
    tipoRepoMock.findOneBy.mockResolvedValueOnce(null);
    await expect(service.actualizarTipo('x', { name: 'N' }, 'u1', '127.0.0.1')).rejects.toThrow(NotFoundException);
    tipoRepoMock.findOneBy.mockResolvedValueOnce(copyEntity(tipoMock));
    expect((await service.actualizarTipo(tipoMock.id, { code: 'V', name: 'Volq', isActive: false }, 'u1', '')).activo).toBe(false);
    tipoRepoMock.findOneBy.mockResolvedValueOnce(copyEntity(tipoMock));
    tipoRepoMock.save.mockRejectedValueOnce({ code: '23505' });
    await expect(service.actualizarTipo(tipoMock.id, { code: 'DUP' }, 'u1', '')).rejects.toThrow(ConflictException);
  });
  it('lista y filtra booleanos como texto HTTP', async () => {
    const mk = () => ({ leftJoinAndSelect: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([vehiculoMock]) });
    const qb1 = mk();
    vehiculoRepoMock.createQueryBuilder.mockReturnValueOnce(qb1);
    expect((await service.listar({ onlyAssignable: true }))[0].esAsignable).toBe(true);
    expect(qb1.andWhere).toHaveBeenCalledWith(
      'vehiculo.estado = :estadoDisponible',
      { estadoDisponible: 'AVAILABLE' },
    );
    const qb2 = mk();
    vehiculoRepoMock.createQueryBuilder.mockReturnValueOnce(qb2);
    await service.listar({ onlyAssignable: 'false' as any, isActive: 'false' as any, page: '2' as any, limit: '5' as any });
    expect(qb2.andWhere).toHaveBeenCalledWith('vehiculo.activo = :activo', { activo: false });
    expect(qb2.andWhere).not.toHaveBeenCalledWith('vehiculo.estado = :estadoDisponible', expect.anything());
    const qb3 = mk();
    vehiculoRepoMock.createQueryBuilder.mockReturnValueOnce(qb3);
    expect(await service.listar({ isActive: false, status: EstadoVehiculo.MANTENIMIENTO, vehicleTypeId: tipoMock.id, plate: 'abc' })).toHaveLength(1);
    expect(qb3.andWhere).toHaveBeenCalledWith(
      'vehiculo.estado = :status',
      { status: 'MAINTENANCE' },
    );
    vehiculoRepoMock.findOne.mockResolvedValueOnce(vehiculoMock);
    await expect(service.obtener(vehiculoMock.id)).resolves.toMatchObject({ esAsignable: true });
    await expect(service.listar({ isActive: false }, { roles: [roles.DRIVER] })).rejects.toThrow(ForbiddenException);
    await expect(service.listar({ limit: '101' as any })).rejects.toThrow(BadRequestException);
    await expect(service.listar({ limit: 'abc' as any })).rejects.toThrow(BadRequestException);
    await expect(service.listar({ page: '1e308' as any })).rejects.toThrow(BadRequestException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(
      copyEntity(vehiculoMock, { activo: false }),
    );
    await expect(service.obtener(vehiculoMock.id, { roles: [roles.DRIVER] })).rejects.toThrow(ForbiddenException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(
      copyEntity(vehiculoMock, { activo: false }),
    );
    await expect(service.obtener(vehiculoMock.id, { roles: [roles.ADMIN] })).resolves.toMatchObject({ activo: false });
    vehiculoRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.obtener('none')).rejects.toThrow(NotFoundException);
  });

  it('crea, actualiza y cambia estado de vehiculos', async () => {
    await expect(service.crear({ vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO, plate: 'ABC123', capacityKg: 8000, capacityYd3: 15, reason: 'abc' }, 'u1', '')).rejects.toThrow(BadRequestException);
    tipoRepoMock.findOne.mockResolvedValueOnce(tipoMock);
    const createdOutOfService = await service.crear({ vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO, plate: 'ABC123', capacityKg: 8000, capacityYd3: 15, reason: '  Falla del sistema de frenos  ' }, 'u1', '');
    expect(createdOutOfService).toMatchObject({
      estado: EstadoVehiculo.FUERA_DE_SERVICIO,
      motivoInhabilitacion: 'Falla del sistema de frenos',
      esAsignable: false,
    });
    tipoRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.crear({ vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.DISPONIBLE, plate: 'ABC123', capacityKg: 8000, capacityYd3: 15 }, 'u1', '')).rejects.toThrow(NotFoundException);
    tipoRepoMock.findOne.mockResolvedValueOnce(tipoMock);
    expect((await service.crear({ vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.DISPONIBLE, plate: 'ABC123', capacityKg: 8000, capacityYd3: 15 }, 'u1', '127.0.0.1')).esAsignable).toBe(true);
    tipoRepoMock.findOne.mockResolvedValueOnce(tipoMock);
    vehiculoRepoMock.save.mockRejectedValueOnce({ code: '23505' });
    await expect(service.crear({ vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.DISPONIBLE, plate: 'ABC123', capacityKg: 8000, capacityYd3: 15 }, 'u1', '')).rejects.toThrow(ConflictException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.actualizar('no', { plate: 'XYZ999' }, 'u1', '')).rejects.toThrow(NotFoundException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(copyEntity(vehiculoMock));
    tipoRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.actualizar(vehiculoMock.id, { vehicleTypeId: 'bad' }, 'u1', '')).rejects.toThrow(NotFoundException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(copyEntity(vehiculoMock));
    tipoRepoMock.findOne.mockResolvedValueOnce(tipoMock);
    expect((await service.actualizar(vehiculoMock.id, { vehicleTypeId: tipoMock.id, vehicleStatus: EstadoVehiculo.MANTENIMIENTO, plate: 'XYZ999', capacityKg: 9000, capacityYd3: 18, isActive: false, reason: 'Taller preventivo' }, 'u1', '127.0.0.1')).esAsignable).toBe(false);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(copyEntity(vehiculoMock));
    vehiculoRepoMock.save.mockRejectedValueOnce({ code: '23505' });
    await expect(service.actualizar(vehiculoMock.id, { plate: 'DUP123' }, 'u1', '')).rejects.toThrow(ConflictException);
    vehiculoRepoMock.findOne.mockResolvedValue(copyEntity(vehiculoMock));
    expect((await service.actualizarEstado(vehiculoMock.id, { vehicleStatus: EstadoVehiculo.EN_SERVICIO }, 'u1', '127.0.0.1')).esAsignable).toBe(false);
    await expect(service.actualizarEstado(vehiculoMock.id, { vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO }, 'u1', '')).rejects.toThrow(BadRequestException);
    expect((await service.actualizarEstado(vehiculoMock.id, { vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO, reason: 'Falla de frenos traseros' }, 'u1', '')).estado).toBe(EstadoVehiculo.FUERA_DE_SERVICIO);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(
      copyEntity(vehiculoMock, { estado: EstadoVehiculo.FUERA_DE_SERVICIO }),
    );
    await expect(service.actualizarEstado(vehiculoMock.id, { vehicleStatus: EstadoVehiculo.DISPONIBLE }, 'u1', '')).rejects.toThrow(ConflictException);
    vehiculoRepoMock.findOne.mockResolvedValueOnce(null);
    await expect(service.actualizarEstado('missing', { vehicleStatus: EstadoVehiculo.MANTENIMIENTO }, 'u1', '')).rejects.toThrow(NotFoundException);
  });

  it('persiste y limpia el motivo de un vehículo inhabilitado', async () => {
    const savedVehicles: Vehiculo[] = [];
    vehiculoRepoMock.save.mockImplementation(async (vehicle: Vehiculo) => {
      savedVehicles.push(copyEntity(vehicle));
      return copyEntity(vehicle);
    });
    vehiculoRepoMock.findOne.mockResolvedValueOnce(copyEntity(vehiculoMock));

    const disabled = await service.actualizarEstado(
      vehiculoMock.id,
      {
        vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO,
        reason: '  Falla de frenos traseros  ',
      },
      'u1',
      '',
    );

    expect(disabled).toMatchObject({
      estado: EstadoVehiculo.FUERA_DE_SERVICIO,
      motivoInhabilitacion: 'Falla de frenos traseros',
      esAsignable: false,
    });
    expect(savedVehicles[0].motivoInhabilitacion).toBe(
      'Falla de frenos traseros',
    );

    vehiculoRepoMock.findOne.mockResolvedValueOnce(copyEntity(savedVehicles[0]));
    const underMaintenance = await service.actualizarEstado(
      vehiculoMock.id,
      { vehicleStatus: EstadoVehiculo.MANTENIMIENTO },
      'u1',
      '',
    );

    expect(underMaintenance).toMatchObject({
      estado: EstadoVehiculo.MANTENIMIENTO,
      motivoInhabilitacion: null,
      esAsignable: false,
    });
    expect(savedVehicles[1].motivoInhabilitacion).toBeNull();
  });
});
