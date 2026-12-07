import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserAccount } from '../users/entities/user-account.entity';
import { CreateProfileDto } from './dto/create.profile.dto';
import { Profile } from './entities/profile.entity';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(Profile)
    private readonly profileRepo: Repository<Profile>,
    @InjectRepository(UserAccount)
    private readonly userAccountRepo: Repository<UserAccount>,
  ) {}

  async create(userAccountId: string, dto: CreateProfileDto): Promise<Profile> {
    if (!(await this.userAccountRepo.exists({ where: { id: userAccountId } }))) {
      throw new NotFoundException('La cuenta no existe.');
    }

    const existing = await this.profileRepo.findOne({
      where: { userAccountId, userRole: dto.userRole },
    });
    if (existing?.isActive) {
      throw new ConflictException('La cuenta ya tiene ese perfil activo.');
    }
    if (existing) {
      existing.isActive = true;
      return this.profileRepo.save(existing);
    }

    return this.profileRepo.save(
      this.profileRepo.create({
        userAccountId,
        userAccount: { id: userAccountId },
        userRole: dto.userRole,
        isActive: true,
      }),
    );
  }

  async findOne(id: string): Promise<Profile> {
    const profile = await this.profileRepo.findOneBy({ id });
    if (!profile) throw new NotFoundException('El perfil no existe.');
    return profile;
  }

  async deactivate(id: string): Promise<void> {
    const profile = await this.findOne(id);
    if (!profile.isActive) return;
    profile.isActive = false;
    await this.profileRepo.save(profile);
  }
}
