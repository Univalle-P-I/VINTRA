import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { roles } from '../../common/enums/roles.enum';
import { CreateMicrorouteDto } from './dto/create-microroute.dto';
import { ReplaceMicrorouteNeighborhoodsDto } from './dto/replace-microroute-neighborhoods.dto';
import { MicrorutasController } from './microrutas.controller';
import { MicrorutasService } from './microrutas.service';

describe('MicrorutasController', () => {
  it('delega creación, listados, detalle y reemplazo de barrios', () => {
    const servicio = {
      crear: jest.fn().mockReturnValue('creada'),
      listar: jest.fn().mockReturnValue('listado'),
      obtenerContrato: jest.fn().mockReturnValue('detalle'),
      listarBarriosAsociados: jest.fn().mockReturnValue('barrios'),
      reemplazarBarrios: jest.fn().mockReturnValue('reemplazados'),
    };
    const controller = new MicrorutasController(
      servicio as unknown as MicrorutasService,
    );
    const crearDto: CreateMicrorouteDto = {
      macrorouteId: '09b2c3dc-0035-4e29-aa18-d9a4e803191d',
      name: 'Ruta',
      code: 'm-001',
      geom: { type: 'MultiLineString', coordinates: [] },
    };
    const query = {
      macrorouteId: '09b2c3dc-0035-4e29-aa18-d9a4e803191d',
      isActive: false,
    };
    const replaceDto = {
      items: [{ neighborhoodId: 'barrio-id', orderVisit: 1 }],
    };

    expect(controller.crear(crearDto)).toBe('creada');
    expect(servicio.crear).toHaveBeenCalledWith(crearDto);
    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('micro-id')).toBe('detalle');
    expect(servicio.obtenerContrato).toHaveBeenCalledWith('micro-id');
    expect(controller.listarBarrios('micro-id')).toBe('barrios');
    expect(servicio.listarBarriosAsociados).toHaveBeenCalledWith('micro-id');
    expect(
      controller.reemplazarBarrios(
        'micro-id',
        replaceDto as ReplaceMicrorouteNeighborhoodsDto,
      ),
    ).toBe('reemplazados');
    expect(servicio.reemplazarBarrios).toHaveBeenCalledWith(
      'micro-id',
      replaceDto,
    );
  });

  it('limita lecturas a ADMIN/OP y creación/reemplazo a ADMIN', () => {
    const reflector = new Reflector();

    expect(reflector.get(ROLES_KEY, MicrorutasController)).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
    ]);
    expect(
      reflector.get(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          MicrorutasController.prototype,
          'crear',
        )?.value,
      ),
    ).toEqual([roles.ADMIN]);
    expect(
      reflector.get(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          MicrorutasController.prototype,
          'reemplazarBarrios',
        )?.value,
      ),
    ).toEqual([roles.ADMIN]);
  });
});
