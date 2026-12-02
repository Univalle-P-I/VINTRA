import { IsDateString, IsOptional, Matches } from 'class-validator';

export class MyAssignmentsQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  date?: string;
}
