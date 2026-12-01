import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { roles } from '../../common/enums/roles.enum';
import { ListNeighborhoodsQueryDto } from './dto/list-neighborhoods-query.dto';
import { BarriosController } from './barrios.controller';
import { BarriosService } from './barrios.service';

describe('BarriosController', () => {
  it('delega listado y detalle al servicio', () => {
    const servicio = {
      listar: jest.fn().mockReturnValue('listado'),
      obtener: jest.fn().mockReturnValue('detalle'),
    };
    const controller = new BarriosController(
      servicio as unknown as BarriosService,
    );
    const query: ListNeighborhoodsQueryDto = { isActive: false };

    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('barrio-id')).toBe('detalle');
    expect(servicio.obtener).toHaveBeenCalledWith('barrio-id');
  });

  it('permite lectura a ADMIN y OP', () => {
    expect(new Reflector().get(ROLES_KEY, BarriosController)).toEqual([
      roles.ADMIN,
      roles.OPERATOR,
    ]);
  });
});
