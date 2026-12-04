import { ApiPropertyOptional } from '@nestjs/swagger';
import { LedgerEntryType, SettlementStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export enum DashboardDateRange {
  TODAY = 'today',
  YESTERDAY = 'yesterday',
  LAST_7_DAYS = '7d',
  LAST_30_DAYS = '30d',
  THIS_MONTH = 'this_month',
  PREV_MONTH = 'prev_month',
  CUSTOM = 'custom',
}

export class SellerDateRangeQueryDto {
  @ApiPropertyOptional({ enum: DashboardDateRange, default: DashboardDateRange.LAST_7_DAYS })
  @IsOptional()
  @IsEnum(DashboardDateRange)
  range?: DashboardDateRange = DashboardDateRange.LAST_7_DAYS;

  @ApiPropertyOptional({ description: 'Custom range start date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Custom range end date (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class SellerTransactionsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: LedgerEntryType })
  @IsOptional()
  @IsEnum(LedgerEntryType)
  entryType?: LedgerEntryType;
}

export class SellerSettlementsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: SettlementStatus })
  @IsOptional()
  @IsEnum(SettlementStatus)
  status?: SettlementStatus;
}
