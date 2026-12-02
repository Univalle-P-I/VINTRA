import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { roles } from '../common/enums/roles.enum';
import { EstadoVehiculo } from './entidades/vehiculo.entity';
import { VehiculosController } from './vehiculos.controller';
import { VehiculosService } from './vehiculos.service';
import type { VehiculoConDisponibilidad } from './vehiculos.service';

describe('VehiculosController', () => {
  let controller: VehiculosController;

  const serviceMock = {
    listarTipos: jest.fn(),
    crearTipo: jest.fn(),
    actualizarTipo: jest.fn(),
    listarEstados: jest.fn(),
    listar: jest.fn(),
    obtener: jest.fn(),
    crear: jest.fn(),
    actualizarEstado: jest.fn(),
    actualizar: jest.fn(),
  };

  const actor: AuthenticatedUser = {
    id: 'admin-id',
    email: 'admin@vintra.local',
    roles: [roles.ADMIN],
  };

  const vehicle: VehiculoConDisponibilidad = {
    id: 'v1',
    tipoVehiculo: {
      id: 'type-1',
      codigo: 'COMP',
      nombre: 'Compactador',
      activo: true,
      creadoEn: new Date('2026-11-21T00:00:00.000Z'),
    },
    estado: EstadoVehiculo.DISPONIBLE,
    motivoInhabilitacion: null,
    placa: 'ABC123',
    capacidadKg: '5000',
    capacidadYd3: '12',
    activo: true,
    esAsignable: true,
    actualizadoEn: new Date('2026-11-21T00:00:00.000Z'),
    creadoEn: new Date('2026-11-21T00:00:00.000Z'),
  };
  const expectedVehicle = {
    id: 'v1',
    vehicleTypeId: 'type-1',
    vehicleStatus: 'AVAILABLE',
    plate: 'ABC123',
    capacityKg: 5000,
    capacityYd3: 12,
    isActive: true,
    isAssignable: true,
    outOfServiceReason: null,
    createdAt: vehicle.creadoEn,
    updatedAt: vehicle.actualizadoEn,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VehiculosController],
      providers: [{ provide: VehiculosService, useValue: serviceMock }],
    }).compile();

    controller = module.get<VehiculosController>(VehiculosController);
  });

  it('delega todas las rutas del controlador al servicio', async () => {
    serviceMock.listarTipos.mockResolvedValue([]);
    serviceMock.crearTipo.mockResolvedValue({ id: 't1' });
    serviceMock.actualizarTipo.mockResolvedValue({ id: 't1' });
    serviceMock.listarEstados.mockReturnValue([
      {
        dbCode: 'AVAILABLE',
        label: 'Disponible',
        allowsAssignment: true,
        allowedNextStatuses: [EstadoVehiculo.EN_SERVICIO],
      },
    ]);
    serviceMock.listar.mockResolvedValue([vehicle]);
    serviceMock.obtener.mockResolvedValue(vehicle);
    serviceMock.crear.mockResolvedValue(vehicle);
    serviceMock.actualizarEstado.mockResolvedValue(vehicle);
    serviceMock.actualizar.mockResolvedValue(vehicle);

    await expect(controller.listarTipos()).resolves.toEqual([]);
    await expect(
      controller.crearTipo({ code: 'COMP', name: 'Compactador' }, actor, '127.0.0.1'),
    ).resolves.toEqual({ id: 't1' });
    await expect(
      controller.actualizarTipo('t1', { name: 'Nuevo' }, actor, '127.0.0.1'),
    ).resolves.toEqual({ id: 't1' });
    expect(controller.listarEstados()).toEqual([
      {
        code: 'AVAILABLE',
        label: 'Disponible',
        allowsAssignment: true,
        allowedNextStatuses: ['IN_USE'],
      },
    ]);
    await expect(
      controller.listar({ status: EstadoVehiculo.DISPONIBLE }, actor),
    ).resolves.toEqual([expectedVehicle]);
    await expect(controller.obtener('v1', actor)).resolves.toEqual(expectedVehicle);
    await expect(
      controller.crear(
        {
          vehicleTypeId: 't1',
          vehicleStatus: EstadoVehiculo.DISPONIBLE,
          plate: 'ABC123',
          capacityKg: 5000,
          capacityYd3: 12,
        },
        actor,
        '127.0.0.1',
      ),
    ).resolves.toEqual(expectedVehicle);
    await expect(
      controller.actualizarEstado(
        'v1',
        { vehicleStatus: EstadoVehiculo.EN_SERVICIO },
        actor,
        '127.0.0.1',
      ),
    ).resolves.toEqual(expectedVehicle);
    await expect(
      controller.actualizar('v1', { plate: 'XYZ999' }, actor, '127.0.0.1'),
    ).resolves.toEqual(expectedVehicle);
  });

  it('rechaza una actualización de vehículo sin campos', async () => {
    await expect(
      controller.actualizar('v1', {}, actor, '127.0.0.1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('publica el motivo y la no asignabilidad tras una inhabilitación', async () => {
    serviceMock.actualizarEstado.mockResolvedValue({
      id: vehicle.id,
      tipoVehiculo: vehicle.tipoVehiculo,
      estado: EstadoVehiculo.FUERA_DE_SERVICIO,
      placa: vehicle.placa,
      capacidadKg: vehicle.capacidadKg,
      capacidadYd3: vehicle.capacidadYd3,
      activo: vehicle.activo,
      motivoInhabilitacion: 'Falla del sistema de frenos',
      esAsignable: false,
      actualizadoEn: vehicle.actualizadoEn,
      creadoEn: vehicle.creadoEn,
    });

    await expect(
      controller.actualizarEstado(
        'v1',
        {
          vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO,
          reason: 'Falla del sistema de frenos',
        },
        actor,
        '127.0.0.1',
      ),
    ).resolves.toMatchObject({
      vehicleStatus: 'OUT_OF_SERVICE',
      isAssignable: false,
      outOfServiceReason: 'Falla del sistema de frenos',
    });
  });
});
