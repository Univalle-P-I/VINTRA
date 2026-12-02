import { Body, Controller, Ip, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { EmailService } from '../common/email/email.service';
import { CreateUserDto } from './dto/create-user.dto';
import { EmailValidationService } from './services/email-validation.service';
import { UserService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly userService: UserService,
    private readonly emailValidationService: EmailValidationService,
    private readonly emailService: EmailService,
  ) {}

  // Por el momento esta public para testeos con postman 
  @Post()
  @Public()
  @UseGuards(ThrottlerGuard)
  async create(@Body() createUserDto: CreateUserDto, @Ip() requestIp: string) {
    const user = await this.userService.createNewUser(createUserDto);
    if(user){
        const token = await this.emailValidationService.saveHashEmailToken(user.email,requestIp,);

        // Uso momentaneo de emailservice, para testeos manuales
    if (token) {
      await this.emailService.sendEmail({
        to: user.email,
        subject: 'Verifica tu correo electrónico',
        text: `Hola ${user.firstName},\n\nTu código para verificar el correo es:\n\n${token}\n\nSi no solicitaste esta cuenta, puedes ignorar este mensaje.`,
      });
    }
  
    return {
      message: 'La cuenta fue creada. Revisa tu correo para validarla.',
      user,
    };
    }
    
  }
}
