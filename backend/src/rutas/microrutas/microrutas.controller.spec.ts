import { AsociarBarriosDto } from './dto/asociar-barrios.dto';
import { CreateMicrorouteDto } from './dto/create-microroute.dto';
import { MicrorutasController } from './microrutas.controller';
import { MicrorutasService } from './microrutas.service';

describe('MicrorutasController', () => {
  it('delega creación, listado, detalle y asociación con sus argumentos', () => {
    const servicio = {
      crear: jest.fn().mockReturnValue('creada'),
      listar: jest.fn().mockReturnValue('listado'),
      obtener: jest.fn().mockReturnValue('detalle'),
      asociarBarrios: jest.fn().mockReturnValue('asociados'),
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
    const asociarDto = { barrios: [{ barrioId: 'barrio-id', ordenVisita: 1 }] };

    expect(controller.crear(crearDto)).toBe('creada');
    expect(servicio.crear).toHaveBeenCalledWith(crearDto);
    expect(controller.listar(query)).toBe('listado');
    expect(servicio.listar).toHaveBeenCalledWith(query);
    expect(controller.obtener('micro-id')).toBe('detalle');
    expect(servicio.obtener).toHaveBeenCalledWith('micro-id');
    expect(
      controller.asociarBarrios('micro-id', asociarDto as AsociarBarriosDto),
    ).toBe('asociados');
    expect(servicio.asociarBarrios).toHaveBeenCalledWith(
      'micro-id',
      asociarDto,
    );
  });
});
