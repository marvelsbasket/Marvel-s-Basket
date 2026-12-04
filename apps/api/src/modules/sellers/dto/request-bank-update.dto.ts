import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BankAccountType } from '@marvels-basket/shared';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RequestBankUpdateDto {
  @ApiProperty({ description: 'Bank account holder name' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bankAccountHolderName!: string;

  @ApiProperty({ description: 'Bank account number (9 to 18 digits)' })
  @IsString()
  @Matches(/^\d{9,18}$/, { message: 'Bank account number must be 9 to 18 digits' })
  bankAccountNumber!: string;

  @ApiProperty({ description: 'IFSC code', example: 'HDFC0001234' })
  @IsString()
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, { message: 'Invalid IFSC code format' })
  bankIfscCode!: string;

  @ApiProperty({ description: 'Bank name' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  bankName!: string;

  @ApiProperty({ enum: BankAccountType })
  @IsEnum(BankAccountType)
  bankAccountType!: BankAccountType;

  @ApiPropertyOptional({ description: 'Optional UPI ID' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  upiId?: string;

  @ApiPropertyOptional({ description: 'Reason for bank account update' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
