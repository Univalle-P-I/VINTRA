import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { AsignacionesController } from './asignaciones.controller';
import { AsignacionesService } from './asignaciones.service';
import { CrearAsignacionDto } from './dto/crear-asignacion.dto';
import { ListAsignacionesQueryDto } from './dto/list-asignaciones-query.dto';

describe('AsignacionesController', () => {
  it('delega creación, listado y detalle con sus argumentos', () => {
    const servicio = {
      crear: jest.fn().mockReturnValue('creada'),
      listar: jest.fn().mockReturnValue('listado'),
      obtener: jest.fn().mockReturnValue('detalle'),
    };
    const controller = new AsignacionesController(
      servicio as unknown as AsignacionesService,
    );
    const dto: CrearAsignacionDto = {
      driverId: 'driver',
      microrouteScheduleId: 'schedule',
      vehicleId: 'vehicle',
      scheduledStartAt: '2026-12-15T06:00:00-05:00',
      scheduledEndAt: '2026-12-15T10:00:00-05:00',
    };
    const query = {} as ListAsignacionesQueryDto;
    const user: AuthenticatedUser = { id: 'admin', roles: [roles.ADMIN] };

    expect(controller.crear(dto)).toBe('creada');
    expect(servicio.crear).toHaveBeenCalledWith(dto);
    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('id', user)).toBe('detalle');
    expect(servicio.obtener).toHaveBeenCalledWith('id', user);
  });

  it('solo permite a administradores y operadores', () => {
    const requeridos = new Reflector().get<roles[]>(
      ROLES_KEY,
      AsignacionesController,
    );

    expect(requeridos).toEqual([roles.ADMIN, roles.OPERATOR]);
  });

  it('permite a conductores consultar un detalle propio', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AsignacionesController.prototype,
      'obtener',
    )?.value;
    const requeridos = new Reflector().get<roles[]>(
      ROLES_KEY,
      handler,
    );

    expect(requeridos).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
      roles.DRIVER,
    ]);
  });
});
