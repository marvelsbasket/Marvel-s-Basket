import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRoleType } from '@prisma/client';
import { Response } from 'express';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import {
  AdminAuditLogsQueryDto,
  AdminCustomerActionDto,
  AdminCustomersQueryDto,
  AdminDateRangeQueryDto,
  UpdatePlatformSettingDto,
} from './dto/admin-dashboard.dto';
import { AdminDashboardService } from './admin-dashboard.service';

@ApiTags('Admin Dashboard, Customers, Reports & Audit')
@ApiBearerAuth('JWT')
@Roles(UserRoleType.ADMIN, UserRoleType.SUPER_ADMIN)
@Controller('admin')
export class AdminDashboardController {
  constructor(private readonly adminService: AdminDashboardService) {}

  @Get('dashboard/overview')
  @ApiOperation({ summary: 'Get marketplace overview KPIs, trends, and pending queues' })
  @ResponseMessage('Admin dashboard overview retrieved')
  async getOverview(@Query() query: AdminDateRangeQueryDto) {
    return this.adminService.getOverview(query);
  }

  @Get('reports/marketplace')
  @ApiOperation({ summary: 'Get authoritative marketplace financial and operational reports' })
  @ResponseMessage('Marketplace reports retrieved')
  async getMarketplaceReports(@Query() query: AdminDateRangeQueryDto) {
    return this.adminService.getMarketplaceReports(query);
  }

  @Get('reports/orders-export')
  @ApiOperation({ summary: 'Export marketplace orders report as CSV' })
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportOrdersCsv(@Query() query: AdminDateRangeQueryDto, @Res() res: Response) {
    const csv = await this.adminService.exportOrdersCsv(query);
    res.setHeader('Content-Disposition', 'attachment; filename="marketplace-orders-report.csv"');
    return res.send(csv);
  }

  @Get('customers')
  @ApiOperation({ summary: 'List customers with search, status filter, and pagination' })
  @ResponseMessage('Customers retrieved')
  async listCustomers(@Query() query: AdminCustomersQueryDto) {
    return this.adminService.listCustomers(query);
  }

  @Get('customers/:customerId')
  @ApiOperation({ summary: 'Get customer details with masked phone and order/refund summaries' })
  @ResponseMessage('Customer detail retrieved')
  async getCustomerDetail(@Param('customerId', new ParseUUIDPipe()) customerId: string) {
    return this.adminService.getCustomerDetail(customerId);
  }

  @Post('customers/:customerId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend a customer account with mandatory reason and audit log' })
  @ResponseMessage('Customer account suspended')
  async suspendCustomer(
    @Param('customerId', new ParseUUIDPipe()) customerId: string,
    @CurrentUser('id') adminUserId: string,
    @Body() dto: AdminCustomerActionDto,
  ) {
    return this.adminService.suspendCustomer(customerId, adminUserId, dto);
  }

  @Post('customers/:customerId/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended customer account with mandatory reason' })
  @ResponseMessage('Customer account reactivated')
  async reactivateCustomer(
    @Param('customerId', new ParseUUIDPipe()) customerId: string,
    @CurrentUser('id') adminUserId: string,
    @Body() dto: AdminCustomerActionDto,
  ) {
    return this.adminService.reactivateCustomer(customerId, adminUserId, dto);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List immutable platform audit logs with filters' })
  @ResponseMessage('Audit logs retrieved')
  async listAuditLogs(@Query() query: AdminAuditLogsQueryDto) {
    return this.adminService.listAuditLogs(query);
  }

  @Get('audit-logs/:id')
  @ApiOperation({ summary: 'Get detailed audit log record' })
  @ResponseMessage('Audit log detail retrieved')
  async getAuditLogDetail(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.adminService.getAuditLogDetail(id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'List non-secret database-backed platform settings' })
  @ResponseMessage('Platform settings retrieved')
  async listPlatformSettings() {
    return this.adminService.listPlatformSettings();
  }

  @Patch('settings/:key')
  @Roles(UserRoleType.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a platform setting (Super Admin only, audited)' })
  @ResponseMessage('Platform setting updated')
  async updatePlatformSetting(
    @Param('key') key: string,
    @CurrentUser('id') adminUserId: string,
    @Body() dto: UpdatePlatformSettingDto,
  ) {
    return this.adminService.updatePlatformSetting(key, adminUserId, dto);
  }
}
