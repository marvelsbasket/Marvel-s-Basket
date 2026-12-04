import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum StoreImageType {
  LOGO = 'LOGO',
  BANNER = 'BANNER',
  STOREFRONT = 'STOREFRONT',
  INTERIOR = 'INTERIOR',
}

export class UploadStoreImageDto {
  @ApiProperty({ enum: StoreImageType })
  @IsEnum(StoreImageType)
  imageType!: StoreImageType;
}
