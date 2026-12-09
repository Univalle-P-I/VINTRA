import { HorariosController } from './horarios.controller';
import { HorariosService } from './horarios.service';

describe('HorariosController', () => {
  const service = {
    listar: jest.fn().mockResolvedValue([]),
    crear: jest.fn().mockResolvedValue({ id: 'schedule-1' }),
    actualizar: jest.fn().mockResolvedValue({ id: 'schedule-1' }),
  };
  const controller = new HorariosController(service as unknown as HorariosService);
  const actor = { id: 'actor-1', roles: ['ADMIN'] };

  beforeEach(() => jest.clearAllMocks());

  it('forwards listing filters', async () => {
    const query = { microrouteId: 'route-1', dayOfWeek: 2 };
    await expect(controller.listar(query)).resolves.toEqual([]);
    expect(service.listar).toHaveBeenCalledWith(query);
  });

  it('forwards create data, actor and request IP', async () => {
    const dto = { name: 'Mañana' };
    await expect(controller.crear(dto as never, actor as never, '127.0.0.1'))
      .resolves.toEqual({ id: 'schedule-1' });
    expect(service.crear).toHaveBeenCalledWith(dto, actor.id, '127.0.0.1');
  });

  it('forwards schedule updates', async () => {
    const dto = { name: 'Turno editado' };
    await controller.actualizar('schedule-1', dto, actor as never, '127.0.0.1');
    expect(service.actualizar).toHaveBeenCalledWith('schedule-1', dto, actor.id, '127.0.0.1');
  });

  it('deactivates without deleting schedule history', async () => {
    await controller.desactivar('schedule-1', actor as never, '127.0.0.1');
    expect(service.actualizar).toHaveBeenCalledWith(
      'schedule-1',
      { isActive: false },
      actor.id,
      '127.0.0.1',
    );
  });
});
