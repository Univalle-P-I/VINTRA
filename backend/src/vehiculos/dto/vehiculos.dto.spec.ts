import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { EstadoVehiculo } from '../entidades/vehiculo.entity';
import { ActualizarEstadoVehiculoDto } from './actualizar-estado-vehiculo.dto';
import { ActualizarTipoVehiculoDto } from './actualizar-tipo-vehiculo.dto';
import { ActualizarVehiculoDto } from './actualizar-vehiculo.dto';
import { ConsultarVehiculosDto } from './consultar-vehiculos.dto';
import { CrearTipoVehiculoDto } from './crear-tipo-vehiculo.dto';
import { CrearVehiculoDto } from './crear-vehiculo.dto';
import { ListarTiposVehiculoDto } from './listar-tipos-vehiculo.dto';
import {
  toApiVehicleStatus,
  toDomainVehicleStatus,
} from './vehicle-status.transformer';

describe('DTOs de VehÃ­culos', () => {
  it('normaliza filtros, booleanos y paginaciÃ³n en ConsultarVehiculosDto', async () => {
    const dto = plainToInstance(ConsultarVehiculosDto, {
      status: EstadoVehiculo.DISPONIBLE,
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      plate: ' abc12 ',
      isActive: 'true',
      onlyAssignable: 'false',
      page: '2',
      limit: '15',
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.plate).toBe('ABC12');
    expect(dto.isActive).toBe(true);
    expect(dto.onlyAssignable).toBe(false);
    expect(dto.page).toBe(2);
    expect(dto.limit).toBe(15);

    const invalidPagination = plainToInstance(ConsultarVehiculosDto, {
      page: 'abc',
      limit: '101',
    });
    const paginationErrors = await validate(invalidPagination);
    expect(paginationErrors.map((error) => error.property).sort()).toEqual([
      'limit',
      'page',
    ]);

    const unsafePage = plainToInstance(ConsultarVehiculosDto, {
      page: '1e308',
    });
    const unsafePageErrors = await validate(unsafePage);
    expect(unsafePageErrors.map((error) => error.property)).toContain('page');

    const emptyDto = plainToInstance(ConsultarVehiculosDto, {
      isActive: '',
      onlyAssignable: true,
      vehicleStatus: 'MAINTENANCE',
    });
    expect(emptyDto.isActive).toBeUndefined();
    expect(emptyDto.onlyAssignable).toBe(true);
    expect(emptyDto.vehicleStatus).toBe(EstadoVehiculo.MANTENIMIENTO);

    const inactiveTypes = plainToInstance(ListarTiposVehiculoDto, {
      isActive: 'false',
    });
    expect(await validate(inactiveTypes)).toHaveLength(0);
    expect(inactiveTypes.isActive).toBe(false);
    expect(
      plainToInstance(ListarTiposVehiculoDto, { isActive: true }).isActive,
    ).toBe(true);
    expect(
      plainToInstance(ListarTiposVehiculoDto, { isActive: 'true' }).isActive,
    ).toBe(true);
    expect(
      plainToInstance(ListarTiposVehiculoDto, { isActive: '' }).isActive,
    ).toBeUndefined();
    expect(
      plainToInstance(ListarTiposVehiculoDto, { isActive: 'maybe' }).isActive,
    ).toBe('maybe');
  });

  it('valida CrearVehiculoDto y ActualizarVehiculoDto con normalizaciÃ³n', async () => {
    const crear = plainToInstance(CrearVehiculoDto, {
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      vehicleStatus: 'AVAILABLE',
      plate: ' abc123 ',
      capacityKg: 8500.5,
      capacityYd3: 16,
      isActive: true,
      reason: '  Alta inicial  ',
    });
    expect(await validate(crear)).toHaveLength(0);
    expect(crear.plate).toBe('ABC123');
    expect(crear.vehicleStatus).toBe(EstadoVehiculo.DISPONIBLE);
    expect(crear.capacityKg).toBe('8500.5');
    expect(crear.capacityYd3).toBe('16');
    expect(crear.reason).toBe('Alta inicial');

    const invalidCapacity = plainToInstance(CrearVehiculoDto, {
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      vehicleStatus: EstadoVehiculo.DISPONIBLE,
      plate: 'ABC123',
      capacityKg: -1,
      capacityYd3: '16',
    });
    expect(
      (await validate(invalidCapacity))
        .map((error) => error.property)
        .sort(),
    ).toEqual(['capacityKg', 'capacityYd3']);

    const stringCapacityKg = plainToInstance(CrearVehiculoDto, {
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: '8500',
      capacityYd3: 16,
    });
    expect(
      (await validate(stringCapacityKg)).map((error) => error.property),
    ).toContain('capacityKg');

    const missingCapacities = plainToInstance(CrearVehiculoDto, {
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      vehicleStatus: 'AVAILABLE',
      plate: 'ABC123',
      capacityKg: undefined,
      capacityYd3: undefined,
      isActive: undefined,
      reason: undefined,
    });
    expect(
      (await validate(missingCapacities)).map((error) => error.property).sort(),
    ).toEqual(['capacityKg', 'capacityYd3']);

    const nullCapacity = plainToInstance(ActualizarVehiculoDto, {
      capacityKg: null,
      capacityYd3: undefined,
    });
    expect(
      (await validate(nullCapacity)).map((error) => error.property),
    ).toContain('capacityKg');

    const stringCapacityYd3 = plainToInstance(ActualizarVehiculoDto, {
      capacityYd3: '2.25',
    });
    expect(
      (await validate(stringCapacityYd3)).map((error) => error.property),
    ).toContain('capacityYd3');

    const actualizar = plainToInstance(ActualizarVehiculoDto, {
      vehicleTypeId: '00000000-0000-4000-8000-000000000001',
      plate: ' xyz789 ',
      vehicleStatus: 'OUT_OF_SERVICE',
      capacityKg: 0,
      capacityYd3: 2.25,
      isActive: false,
      reason: '  Cambio de placa  ',
    });
    expect(await validate(actualizar)).toHaveLength(0);
    expect(actualizar.plate).toBe('XYZ789');
    expect(actualizar.vehicleStatus).toBe(EstadoVehiculo.FUERA_DE_SERVICIO);
    expect(actualizar.capacityKg).toBe('0');
    expect(actualizar.capacityYd3).toBe('2.25');

    const emptyUpdate = plainToInstance(ActualizarVehiculoDto, {
      vehicleTypeId: undefined,
      vehicleStatus: undefined,
      plate: undefined,
      capacityKg: undefined,
      capacityYd3: undefined,
      isActive: undefined,
      reason: undefined,
    });
    expect(await validate(emptyUpdate)).toHaveLength(0);
  });

  it('convierte estados entre el contrato HTTP y el dominio', () => {
    expect(toDomainVehicleStatus('AVAILABLE')).toBe(EstadoVehiculo.DISPONIBLE);
    expect(toDomainVehicleStatus('OTHER')).toBe('OTHER');
    expect(toDomainVehicleStatus(1)).toBe(1);
    expect(toApiVehicleStatus(EstadoVehiculo.EN_SERVICIO)).toBe('IN_USE');
    expect(toApiVehicleStatus('other' as EstadoVehiculo)).toBe('other');
  });

  it('valida ActualizarEstadoVehiculoDto y DTOs de tipo de vehÃ­culo', async () => {
    const estadoDto = plainToInstance(ActualizarEstadoVehiculoDto, {
      vehicleStatus: EstadoVehiculo.FUERA_DE_SERVICIO,
      reason: '  Falla de transmisiÃ³n  ',
    });
    expect(await validate(estadoDto)).toHaveLength(0);
    const estadoSinMotivo = plainToInstance(ActualizarEstadoVehiculoDto, {
      vehicleStatus: EstadoVehiculo.DISPONIBLE,
      reason: undefined,
    });
    expect(await validate(estadoSinMotivo)).toHaveLength(0);
    expect(estadoDto.reason).toBe('Falla de transmisiÃ³n');

    const nullReason = plainToInstance(ActualizarEstadoVehiculoDto, {
      vehicleStatus: EstadoVehiculo.DISPONIBLE,
      reason: null,
    });
    expect(
      (await validate(nullReason)).map((error) => error.property),
    ).toContain('reason');

    const crearTipo = plainToInstance(CrearTipoVehiculoDto, {
      code: ' comp ',
      name: '  Compactador  ',
    });
    expect(await validate(crearTipo)).toHaveLength(0);
    expect(crearTipo.code).toBe('COMP');
    expect(crearTipo.name).toBe('Compactador');

    const actTipo = plainToInstance(ActualizarTipoVehiculoDto, {
      code: ' volq ',
      name: '  Volqueta  ',
      isActive: false,
    });
    expect(await validate(actTipo)).toHaveLength(0);
    expect(actTipo.code).toBe('VOLQ');
  });
});
