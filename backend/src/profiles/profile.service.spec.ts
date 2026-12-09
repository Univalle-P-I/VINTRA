import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { roles } from '../common/enums/roles.enum';
import { UserAccount } from '../users/entities/user-account.entity';
import { CreateProfileDto } from './dto/create.profile.dto';
import { Profile } from './entities/profile.entity';
import { ProfileService } from './profile.service';

describe('ProfileService', () => {
  let service: ProfileService;
  let profile: Profile;
  let profileRepo: jest.Mocked<Partial<Repository<Profile>>>;
  let userRepo: jest.Mocked<Partial<Repository<UserAccount>>>;

  beforeEach(() => {
    profile = {
      id: 'profile-1',
      userAccountId: 'user-1',
      userRole: roles.OPERATOR,
      isActive: true,
    } as Profile;
    profileRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      findOneBy: jest.fn().mockResolvedValue(profile),
      create: jest.fn((value) => value as Profile),
      save: jest.fn().mockImplementation(async (value) => value as Profile),
    };
    userRepo = { exists: jest.fn().mockResolvedValue(true) };
    service = new ProfileService(
      profileRepo as Repository<Profile>,
      userRepo as Repository<UserAccount>,
    );
  });

  it('crea un perfil activo para una cuenta existente', async () => {
    const dto = { userRole: roles.OPERATOR } as CreateProfileDto;
    const result = await service.create('user-1', dto);
    expect(result).toMatchObject({
      userAccountId: 'user-1',
      userRole: roles.OPERATOR,
      isActive: true,
    });
  });

  it('reactiva perfiles existentes y rechaza duplicar un perfil activo', async () => {
    profile.isActive = false;
    profileRepo.findOne!.mockResolvedValueOnce(profile);
    await expect(
      service.create('user-1', { userRole: roles.OPERATOR } as CreateProfileDto),
    ).resolves.toMatchObject({ isActive: true });

    profile.isActive = true;
    profileRepo.findOne!.mockResolvedValueOnce(profile);
    await expect(
      service.create('user-1', { userRole: roles.OPERATOR } as CreateProfileDto),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza crear un perfil para una cuenta inexistente', async () => {
    userRepo.exists!.mockResolvedValueOnce(false);
    await expect(
      service.create('missing-user', { userRole: roles.OPERATOR } as CreateProfileDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('encuentra y desactiva perfiles', async () => {
    await expect(service.findOne('profile-1')).resolves.toBe(profile);
    await service.deactivate('profile-1');
    expect(profileRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'profile-1', isActive: false }),
    );
  });
});
