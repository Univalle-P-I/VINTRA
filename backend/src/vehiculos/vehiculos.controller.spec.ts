import { ExecutionContext } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';

import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { roles } from '../common/enums/roles.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { EstadoVehiculo } from './entidades/vehiculo.entity';
import { VehiculosController } from './vehiculos.controller';
import { VehiculosService } from './vehiculos.service';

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

  const vehicle = {
    id: 'v1',
    tipoVehiculo: { id: 't1' },
    estado: EstadoVehiculo.DISPONIBLE,
    placa: 'ABC123',
    capacidadKg: '5000',
    capacidadYd3: '12',
    activo: true,
    creadoEn: new Date('2026-01-01T00:00:00.000Z'),
    actualizadoEn: new Date('2026-01-01T00:00:00.000Z'),
    esAsignable: true,
    motivoInhabilitacion: null,
  };
  const vehicleType = {
    id: 't1',
    codigo: 'COMP',
    nombre: 'Compactador',
    activo: true,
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
    serviceMock.crearTipo.mockResolvedValue(vehicleType);
    serviceMock.actualizarTipo.mockResolvedValue(vehicleType);
    serviceMock.listarEstados.mockReturnValue([]);
    serviceMock.listar.mockResolvedValue([]);
    serviceMock.obtener.mockResolvedValue(vehicle);
    serviceMock.crear.mockResolvedValue(vehicle);
    serviceMock.actualizarEstado.mockResolvedValue(vehicle);
    serviceMock.actualizar.mockResolvedValue(vehicle);

    await expect(controller.listarTipos()).resolves.toEqual([]);
    await expect(
      controller.crearTipo({ code: 'COMP', name: 'Compactador' }, actor, '127.0.0.1'),
    ).resolves.toEqual({ id: 't1', code: 'COMP', name: 'Compactador', isActive: true });
    await expect(
      controller.actualizarTipo('t1', { name: 'Nuevo' }, actor, '127.0.0.1'),
    ).resolves.toEqual({ id: 't1', code: 'COMP', name: 'Compactador', isActive: true });
    expect(controller.listarEstados()).toEqual([]);
    await expect(
      controller.listar({ vehicleStatus: EstadoVehiculo.DISPONIBLE }),
    ).resolves.toEqual([]);
    await expect(controller.obtener('v1')).resolves.toEqual({
      id: 'v1',
      vehicleTypeId: 't1',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: 5000,
      capacityYd3: 12,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await expect(
      controller.crear(
        {
          vehicleTypeId: 't1',
          vehicleStatus: EstadoVehiculo.DISPONIBLE,
          plate: 'ABC123',
          capacityKg: '5000',
          capacityYd3: '12',
        },
        actor,
        '127.0.0.1',
      ),
    ).resolves.toEqual({
      id: 'v1',
      vehicleTypeId: 't1',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: 5000,
      capacityYd3: 12,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await expect(
      controller.actualizarEstado(
        'v1',
        { vehicleStatus: EstadoVehiculo.EN_SERVICIO },
        actor,
        '127.0.0.1',
      ),
    ).resolves.toEqual({
      id: 'v1',
      vehicleTypeId: 't1',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: 5000,
      capacityYd3: 12,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await expect(
      controller.actualizar('v1', { plate: 'XYZ999' }, actor, '127.0.0.1'),
    ).resolves.toEqual({
      id: 'v1',
      vehicleTypeId: 't1',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: 5000,
      capacityYd3: 12,
      isActive: true,
      isAssignable: true,
      outOfServiceReason: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('rechaza por HTTP payloads con placa invalida o capacidad negativa mediante ValidationPipe', async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [VehiculosController],
      providers: [{ provide: VehiculosService, useValue: serviceMock }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest();
          req.user = actor;
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    const app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    await request(app.getHttpServer())
      .post('/api/v1/vehicles')
      .send({
        vehicleTypeId: '00000000-0000-4000-8000-000000000001',
        vehicleStatus: 'available',
        plate: 'INVALIDA-123',
        capacityKg: '-50',
        capacityYd3: '12',
      })
      .expect(400);

    expect(serviceMock.crear).not.toHaveBeenCalled();
    await app.close();
  });
});
