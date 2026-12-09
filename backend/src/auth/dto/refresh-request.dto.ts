import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RefreshRequestDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  refreshToken!: string;
}
