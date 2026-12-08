import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Patch,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import { RefreshRequestDto } from './dto/refresh-request.dto';
import { PasswordResetRequestDto } from './dto/password-reset-request.dto';
import { ResetPwdDto } from './dto/reset-pwd.dto';
import { ChangePwdDto } from '../users/dto/change-pwd.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.authenticate(dto, req.ip);
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getCurrentUser(user.id);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshRequestDto, @Ip() requestIp: string) {
    return this.authService.refresh(dto.refreshToken, requestIp);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    if (!user.sid) throw new UnauthorizedException('La sesión no es válida.');
    await this.authService.revokeCurrentSession(user.sid);
  }

  @Public()
  @Post('password-reset-requests')
  @HttpCode(202)
  async requestPasswordReset(
    @Body() dto: PasswordResetRequestDto,
    @Ip() requestIp: string,
  ): Promise<void> {
    await this.authService.forgotPassword(dto.email, requestIp);
  }

  @Public()
  @Post('password-resets')
  @HttpCode(204)
  async resetPassword(@Body() dto: ResetPwdDto): Promise<void> {
    await this.authService.resetPassword(dto);
  }

  @Patch('password')
  @HttpCode(204)
  async changePassword(
    @Body() dto: ChangePwdDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    if (!user.sid) throw new UnauthorizedException('La sesión no es válida.');
    await this.authService.changePassword(user.id, user.sid, dto);
  }
}
