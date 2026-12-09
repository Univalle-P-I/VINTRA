import { UsersController } from './users.controller';

describe('UsersController', () => {
  const service = {
    listUsers: jest.fn(), createNewUser: jest.fn(), getUser: jest.fn(),
    updateUser: jest.fn(), createUserProfile: jest.fn(), removeUserProfile: jest.fn(),
  };
  const controller = new UsersController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('delegates account list, creation, read, update, and profile creation', async () => {
    const query = { q: 'Ana' } as any;
    const dto = { email: 'ana@example.test' } as any;
    const actor = { id: 'admin-id' } as any;
    await controller.list(query);
    await controller.create(dto, actor, '127.0.0.1');
    await controller.get('user-id');
    await controller.update('user-id', dto, actor, '127.0.0.1');
    await controller.createProfile('user-id', { userRole: 'OP' } as any, actor, '127.0.0.1');
    expect(service.listUsers).toHaveBeenCalledWith(query);
    expect(service.createNewUser).toHaveBeenCalledWith(dto, 'admin-id', '127.0.0.1');
    expect(service.getUser).toHaveBeenCalledWith('user-id');
    expect(service.updateUser).toHaveBeenCalledWith('user-id', dto, 'admin-id', '127.0.0.1');
    expect(service.createUserProfile).toHaveBeenCalledWith('user-id', { userRole: 'OP' }, 'admin-id', '127.0.0.1');
  });

  it('delegates profile removal with the actor and request IP', async () => {
    await controller.removeProfile('user-id', 'DRIVER' as any, { id: 'admin-id' } as any, '127.0.0.1');
    expect(service.removeUserProfile).toHaveBeenCalledWith('user-id', 'DRIVER', 'admin-id', '127.0.0.1');
  });
});
