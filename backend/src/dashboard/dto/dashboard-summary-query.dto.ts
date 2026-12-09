import { IsOptional, Matches } from 'class-validator';

export class DashboardSummaryQueryDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date debe tener formato YYYY-MM-DD.',
  })
  date?: string;
}
