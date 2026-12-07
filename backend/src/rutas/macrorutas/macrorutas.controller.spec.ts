import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { roles } from '../../common/enums/roles.enum';
import { MacrorutasController } from './macrorutas.controller';
import { MacrorutasService } from './macrorutas.service';

describe('MacrorutasController', () => {
  it('delega creación, listado y detalle al servicio', () => {
    const servicio = {
      crear: jest.fn().mockReturnValue('creada'),
      listar: jest.fn().mockReturnValue('listado'),
      obtenerContrato: jest.fn().mockReturnValue('detalle'),
      actualizarGeometria: jest.fn().mockReturnValue('actualizada'),
    };
    const controller = new MacrorutasController(
      servicio as unknown as MacrorutasService,
    );
    const dto = {
      name: 'Centro',
      code: 'M-001',
      geom: { type: 'MultiLineString', coordinates: [] },
    };
    const query = { isActive: false };

    expect(controller.crear(dto)).toBe('creada');
    expect(servicio.crear).toHaveBeenCalledWith(dto);
    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('macro-id')).toBe('detalle');
    expect(servicio.obtenerContrato).toHaveBeenCalledWith('macro-id');
    expect(
      controller.actualizarGeometria('macro-id', { geom: dto.geom }),
    ).toBe('actualizada');
    expect(servicio.actualizarGeometria).toHaveBeenCalledWith('macro-id', {
      geom: dto.geom,
    });
  });

  it('limita las lecturas a ADMIN/OP y la creación a ADMIN', () => {
    const reflector = new Reflector();

    expect(reflector.get(ROLES_KEY, MacrorutasController)).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
    ]);
    expect(
      reflector.get(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          MacrorutasController.prototype,
          'crear',
        )?.value,
      ),
    ).toEqual([roles.ADMIN]);
    expect(
      reflector.get(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          MacrorutasController.prototype,
          'actualizarGeometria',
        )?.value,
      ),
    ).toEqual([roles.ADMIN]);
  });
});
