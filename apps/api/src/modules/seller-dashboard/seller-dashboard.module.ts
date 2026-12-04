import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module';
import { SellerDashboardController } from './seller-dashboard.controller';
import { SellerDashboardService } from './seller-dashboard.service';

@Module({
  imports: [PrismaModule],
  controllers: [SellerDashboardController],
  providers: [SellerDashboardService],
  exports: [SellerDashboardService],
})
export class SellerDashboardModule {}
