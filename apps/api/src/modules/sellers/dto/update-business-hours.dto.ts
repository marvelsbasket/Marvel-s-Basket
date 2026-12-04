import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class BusinessHourItemDto {
  @ApiProperty({ description: 'Day of week (0 = Sunday, 6 = Saturday)', minimum: 0, maximum: 6 })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiProperty({ description: 'Opening time in HH:MM (24-hour IST)', example: '07:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'openingTime must be in HH:MM format' })
  openingTime!: string;

  @ApiProperty({ description: 'Closing time in HH:MM (24-hour IST)', example: '22:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/, { message: 'closingTime must be in HH:MM format' })
  closingTime!: string;

  @ApiProperty({ description: 'Whether the store is closed on this day', default: false })
  @IsBoolean()
  isClosed!: boolean;
}

export class UpdateBusinessHoursDto {
  @ApiProperty({ type: [BusinessHourItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => BusinessHourItemDto)
  hours!: BusinessHourItemDto[];
}
