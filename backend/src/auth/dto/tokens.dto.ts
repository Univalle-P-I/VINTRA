import { IsString, IsNotEmpty } from 'class-validator';

export class TokensDto {
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;

  @IsString()
  @IsNotEmpty()
  accessToken!: string;
}
