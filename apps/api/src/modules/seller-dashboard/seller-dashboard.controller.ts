import { Controller, Get, Header, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRoleType } from '@prisma/client';
import { Response } from 'express';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  SellerDateRangeQueryDto,
  SellerSettlementsQueryDto,
  SellerTransactionsQueryDto,
} from './dto/seller-dashboard-query.dto';
import { SellerDashboardService } from './seller-dashboard.service';

@ApiTags('Seller Dashboard & Analytics')
@ApiBearerAuth('JWT')
@Roles(UserRoleType.SELLER)
@Controller('seller')
export class SellerDashboardController {
  constructor(private readonly dashboardService: SellerDashboardService) {}

  @Get('dashboard/overview')
  @ApiOperation({ summary: 'Get authenticated seller dashboard overview KPIs and widgets' })
  @ResponseMessage('Seller dashboard overview retrieved')
  async getOverview(
    @CurrentUser('id') userId: string,
    @Query() query: SellerDateRangeQueryDto,
  ) {
    return this.dashboardService.getOverview(userId, query);
  }

  @Get('analytics/sales')
  @ApiOperation({ summary: 'Get seller sales analytics, product performance, and category breakdown' })
  @ResponseMessage('Seller sales analytics retrieved')
  async getSalesAnalytics(
    @CurrentUser('id') userId: string,
    @Query() query: SellerDateRangeQueryDto,
  ) {
    return this.dashboardService.getSalesAnalytics(userId, query);
  }

  @Get('analytics/orders-export')
  @ApiOperation({ summary: 'Export seller orders report as CSV' })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportOrdersCsv(
    @CurrentUser('id') userId: string,
    @Query() query: SellerDateRangeQueryDto,
    @Res() res: Response,
  ) {
    const csv = await this.dashboardService.exportOrdersCsv(userId, query);
    res.setHeader('Content-Disposition', 'attachment; filename="seller-orders-report.csv"');
    return res.send(csv);
  }

  @Get('earnings/summary')
  @ApiOperation({ summary: 'Get seller earnings summary (gross, commission, refunds, net, settlements)' })
  @ResponseMessage('Seller earnings summary retrieved')
  async getEarningsSummary(
    @CurrentUser('id') userId: string,
    @Query() query: SellerDateRangeQueryDto,
  ) {
    return this.dashboardService.getEarningsSummary(userId, query);
  }

  @Get('earnings/transactions')
  @ApiOperation({ summary: 'Get paginated seller ledger transactions' })
  @ResponseMessage('Seller ledger transactions retrieved')
  async getLedgerTransactions(
    @CurrentUser('id') userId: string,
    @Query() query: SellerTransactionsQueryDto,
  ) {
    return this.dashboardService.getLedgerTransactions(userId, query);
  }

  @Get('settlements')
  @ApiOperation({ summary: 'Get paginated seller settlement history' })
  @ResponseMessage('Seller settlements retrieved')
  async getSettlements(
    @CurrentUser('id') userId: string,
    @Query() query: SellerSettlementsQueryDto,
  ) {
    return this.dashboardService.getSettlements(userId, query);
  }

  @Get('settlements/:settlementId')
  @ApiOperation({ summary: 'Get seller settlement detail by ID' })
  @ResponseMessage('Seller settlement detail retrieved')
  async getSettlementDetail(
    @CurrentUser('id') userId: string,
    @Param('settlementId', new ParseUUIDPipe()) settlementId: string,
  ) {
    return this.dashboardService.getSettlementDetail(userId, settlementId);
  }
}
