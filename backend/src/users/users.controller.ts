import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { roles } from '../common/enums/roles.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { CreateUserProfileDto } from './dto/create-user-profile.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @Roles(roles.ADMIN)
  list(@Query() query: ListUsersQueryDto) {
    return this.userService.listUsers(query);
  }

  @Post()
  @Roles(roles.ADMIN)
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.userService.createNewUser(dto, actor.id, requestIp);
  }

  @Get(':userId')
  @Roles(roles.ADMIN)
  get(@Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string) {
    return this.userService.getUser(userId);
  }

  @Patch(':userId')
  @Roles(roles.ADMIN)
  update(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.userService.updateUser(userId, dto, actor.id, requestIp);
  }

  @Post(':userId/profiles')
  @Roles(roles.ADMIN)
  createProfile(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: CreateUserProfileDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.userService.createUserProfile(
      userId,
      dto,
      actor.id,
      requestIp,
    );
  }

  @Delete(':userId/profiles/:userRole')
  @Roles(roles.ADMIN)
  removeProfile(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Param('userRole', new ParseEnumPipe(roles)) userRole: roles,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() requestIp: string,
  ) {
    return this.userService.removeUserProfile(
      userId,
      userRole,
      actor.id,
      requestIp,
    );
  }
}
