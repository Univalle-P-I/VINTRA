import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { AsignacionesController } from './asignaciones.controller';
import { AsignacionesService } from './asignaciones.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { ListAssignmentsQueryDto } from './dto/list-assignments-query.dto';
import { MyAssignmentsQueryDto } from './dto/my-assignments-query.dto';

describe('AsignacionesController', () => {
  it('delega las operaciones con la identidad y la IP del actor', () => {
    const servicio = {
      crear: jest.fn().mockReturnValue('creada'),
      listar: jest.fn().mockReturnValue('listado'),
      obtener: jest.fn().mockReturnValue('detalle'),
      obtenerMias: jest.fn().mockReturnValue('mias'),
      obtenerOrdenTrabajo: jest.fn().mockReturnValue('orden'),
      obtenerHistorial: jest.fn().mockReturnValue('historial'),
    };
    const controller = new AsignacionesController(
      servicio as unknown as AsignacionesService,
    );
    const dto: CreateAssignmentDto = {
      driverId: '22222222-2222-4222-8222-222222222222',
      microrouteScheduleId: '11111111-1111-4111-8111-111111111111',
      vehicleId: '33333333-3333-4333-8333-333333333333',
      scheduledStartAt: '2026-12-15T06:00:00-05:00',
      scheduledEndAt: '2026-12-15T10:00:00-05:00',
    };
    const query = {} as ListAssignmentsQueryDto;
    const myQuery = {} as MyAssignmentsQueryDto;
    const user: AuthenticatedUser = { id: 'admin', roles: [roles.ADMIN] };
    const requestIp = '127.0.0.1';

    expect(controller.crear(dto, user, requestIp)).toBe('creada');
    expect(servicio.crear).toHaveBeenCalledWith(dto, user.id, requestIp);
    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('id', user)).toBe('detalle');
    expect(servicio.obtener).toHaveBeenCalledWith('id', user);
    expect(controller.obtenerMias(user, myQuery)).toBe('mias');
    expect(servicio.obtenerMias).toHaveBeenCalledWith(user, myQuery);
    expect(controller.obtenerOrdenTrabajo('id', user)).toBe('orden');
    expect(servicio.obtenerOrdenTrabajo).toHaveBeenCalledWith('id', user);
    expect(controller.obtenerHistorial('id')).toBe('historial');
    expect(servicio.obtenerHistorial).toHaveBeenCalledWith('id');
  });

  it('aplica los roles por operación', () => {
    const reflector = new Reflector();
    const rolesDe = (nombre: string) => {
      const handler = Object.getOwnPropertyDescriptor(
        AsignacionesController.prototype,
        nombre,
      )?.value;
      return reflector.get<roles[]>(ROLES_KEY, handler);
    };

    expect(rolesDe('crear')).toEqual([roles.ADMIN, roles.OPERATOR]);
    expect(rolesDe('listar')).toEqual([roles.ADMIN, roles.OPERATOR]);
    expect(rolesDe('obtener')).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
      roles.DRIVER,
    ]);
    expect(rolesDe('obtenerMias')).toEqual([roles.DRIVER]);
    expect(rolesDe('obtenerOrdenTrabajo')).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
      roles.DRIVER,
    ]);
    expect(rolesDe('obtenerHistorial')).toEqual([roles.ADMIN, roles.OPERATOR]);
  });
});
