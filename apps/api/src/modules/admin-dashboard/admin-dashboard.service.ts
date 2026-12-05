import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  ProductStatus,
  RefundStatus,
  ReviewStatus,
  SellerProductStatus,
  SellerStatus,
  SettlementStatus,
  UserRoleType,
  UserStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  AdminAuditLogsQueryDto,
  AdminCustomerActionDto,
  AdminCustomersQueryDto,
  AdminDateRange,
  AdminDateRangeQueryDto,
  UpdatePlatformSettingDto,
} from './dto/admin-dashboard.dto';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const EXCLUDED_ORDER_STATUSES = new Set<OrderStatus>([
  OrderStatus.CANCELLED,
  OrderStatus.REJECTED,
  OrderStatus.FAILED,
  OrderStatus.REFUNDED,
]);

const SENSITIVE_KEY_PATTERN = /(password|token|secret|encrypted|otp|apiKey|privateKey|razorpay|database|redis|resend|cloudinary)/i;

function toPaise(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Math.round(Number(val) * 100);
}

function fromPaise(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, phone.length - 4))}${phone.slice(-4)}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function redactMetadata(obj: unknown): unknown {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(redactMetadata);
  if (typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactMetadata(v);
      }
    }
    return out;
  }
  return obj;
}

@Injectable()
export class AdminDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  resolveDateRange(query: AdminDateRangeQueryDto) {
    const range = query.range ?? AdminDateRange.LAST_7_DAYS;
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const istYear = nowIst.getUTCFullYear();
    const istMonth = nowIst.getUTCMonth();
    const istDay = nowIst.getUTCDate();

    const startOfTodayUtc = new Date(Date.UTC(istYear, istMonth, istDay) - IST_OFFSET_MS);
    const endOfTodayUtc = new Date(startOfTodayUtc.getTime() + DAY_MS - 1);

    let from: Date;
    let to: Date = endOfTodayUtc;

    switch (range) {
      case AdminDateRange.TODAY:
        from = startOfTodayUtc;
        break;
      case AdminDateRange.YESTERDAY:
        from = new Date(startOfTodayUtc.getTime() - DAY_MS);
        to = new Date(startOfTodayUtc.getTime() - 1);
        break;
      case AdminDateRange.LAST_7_DAYS:
        from = new Date(startOfTodayUtc.getTime() - 6 * DAY_MS);
        break;
      case AdminDateRange.LAST_30_DAYS:
        from = new Date(startOfTodayUtc.getTime() - 29 * DAY_MS);
        break;
      case AdminDateRange.THIS_MONTH:
        from = new Date(Date.UTC(istYear, istMonth, 1) - IST_OFFSET_MS);
        break;
      case AdminDateRange.PREV_MONTH: {
        const prevStart = new Date(Date.UTC(istYear, istMonth - 1, 1) - IST_OFFSET_MS);
        const currStart = new Date(Date.UTC(istYear, istMonth, 1) - IST_OFFSET_MS);
        from = prevStart;
        to = new Date(currStart.getTime() - 1);
        break;
      }
      case AdminDateRange.CUSTOM: {
        if (!query.from || !query.to) {
          throw new BadRequestException('Both from and to dates are required for custom range');
        }
        from = new Date(query.from);
        to = new Date(query.to);
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
          throw new BadRequestException('Invalid custom date range');
        }
        if (to.getTime() - from.getTime() > 366 * DAY_MS) {
          throw new BadRequestException('Custom date range cannot exceed 366 days');
        }
        break;
      }
      default:
        from = new Date(startOfTodayUtc.getTime() - 6 * DAY_MS);
    }

    return {
      range,
      from,
      to,
      fromIstDate: this.toIstDateKey(from),
      toIstDate: this.toIstDateKey(to),
      timezone: 'Asia/Kolkata',
    };
  }

  private toIstDateKey(date: Date): string {
    return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  }

  /**
   * Marketplace Overview KPIs & operational queues.
   */
  async getOverview(query: AdminDateRangeQueryDto) {
    const bounds = this.resolveDateRange(query);
    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const todayStartUtc = new Date(
      Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()) - IST_OFFSET_MS,
    );

    const [
      totalCustomers,
      activeCustomers,
      totalSellers,
      activeSellers,
      pendingSellers,
      suspendedSellers,
      totalMasterProducts,
      draftProducts,
      activeListings,
      ordersToday,
      activeOrders,
      completedOrders,
      cancelledOrders,
      successfulPaymentsCount,
      failedPaymentsCount,
      pendingRefundsCount,
      reportedReviewsCount,
      periodOrders,
      periodPaymentsAgg,
      periodRefundsAgg,
      recentOrders,
      recentPaymentFailures,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { deletedAt: null, userRoles: { some: { role: { roleType: UserRoleType.CUSTOMER } } } },
      }),
      this.prisma.user.count({
        where: {
          deletedAt: null,
          status: UserStatus.ACTIVE,
          userRoles: { some: { role: { roleType: UserRoleType.CUSTOMER } } },
        },
      }),
      this.prisma.seller.count(),
      this.prisma.seller.count({ where: { status: SellerStatus.APPROVED_ACTIVE } }),
      this.prisma.seller.count({
        where: { status: { in: [SellerStatus.PENDING_VERIFICATION, SellerStatus.UNDER_REVIEW] } },
      }),
      this.prisma.seller.count({ where: { status: SellerStatus.SUSPENDED } }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null, status: ProductStatus.DRAFT } }),
      this.prisma.sellerProduct.count({
        where: { deletedAt: null, status: SellerProductStatus.ACTIVE },
      }),
      this.prisma.order.count({ where: { createdAt: { gte: todayStartUtc } } }),
      this.prisma.order.count({
        where: {
          status: { in: [OrderStatus.PENDING, OrderStatus.CONFIRMED, OrderStatus.PACKED, OrderStatus.OUT_FOR_DELIVERY] },
        },
      }),
      this.prisma.order.count({
        where: { status: OrderStatus.DELIVERED, createdAt: { gte: bounds.from, lte: bounds.to } },
      }),
      this.prisma.order.count({
        where: {
          status: { in: [OrderStatus.CANCELLED, OrderStatus.REJECTED, OrderStatus.FAILED] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
      }),
      this.prisma.payment.count({
        where: {
          status: { in: [PaymentStatus.CAPTURED, PaymentStatus.SUCCESS] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
      }),
      this.prisma.payment.count({
        where: { status: PaymentStatus.FAILED, createdAt: { gte: bounds.from, lte: bounds.to } },
      }),
      this.prisma.refund.count({
        where: { status: { in: [RefundStatus.PENDING, RefundStatus.PROCESSING] } },
      }),
      this.prisma.reviewReport.count({ where: { status: 'OPEN' } }),
      this.prisma.order.findMany({
        where: { createdAt: { gte: bounds.from, lte: bounds.to } },
        select: {
          status: true,
          totalAmount: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: { in: [PaymentStatus.CAPTURED, PaymentStatus.SUCCESS] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.refund.aggregate({
        where: {
          status: { in: [RefundStatus.PROCESSED, RefundStatus.COMPLETED] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          totalAmount: true,
          storeNameSnapshot: true,
          createdAt: true,
        },
      }),
      this.prisma.payment.findMany({
        where: { status: PaymentStatus.FAILED },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          orderId: true,
          amount: true,
          provider: true,
          failureReason: true,
          createdAt: true,
          order: { select: { orderNumber: true } },
        },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
          actor: { select: { name: true, email: true } },
        },
      }),
    ]);

    let periodGrossPaise = 0;
    const trendMap = new Map<string, { date: string; orders: number; grossSales: number }>();

    for (const o of periodOrders) {
      const dateKey = this.toIstDateKey(o.createdAt);
      const bucket = trendMap.get(dateKey) ?? { date: dateKey, orders: 0, grossSales: 0 };
      bucket.orders += 1;
      if (!EXCLUDED_ORDER_STATUSES.has(o.status)) {
        const amtP = toPaise(o.totalAmount);
        periodGrossPaise += amtP;
        bucket.grossSales = fromPaise(toPaise(bucket.grossSales) + amtP);
      }
      trendMap.set(dateKey, bucket);
    }

    return {
      dateRange: {
        range: bounds.range,
        from: bounds.from.toISOString(),
        to: bounds.to.toISOString(),
        fromIstDate: bounds.fromIstDate,
        toIstDate: bounds.toIstDate,
        timezone: bounds.timezone,
      },
      metrics: {
        totalCustomers,
        activeCustomers,
        totalSellers,
        activeSellers,
        pendingSellers,
        suspendedSellers,
        totalMasterProducts,
        draftProducts,
        activeListings,
        ordersToday,
        activeOrders,
        completedOrders,
        cancelledOrders,
        successfulPaymentsCount,
        failedPaymentsCount,
        pendingRefundsCount,
        reportedReviewsCount,
        periodGrossOrderValue: fromPaise(periodGrossPaise),
        periodCollectedPayments: fromPaise(toPaise(periodPaymentsAgg._sum.amount)),
        periodRefundsTotal: fromPaise(toPaise(periodRefundsAgg._sum.amount)),
      },
      salesTrend: Array.from(trendMap.values()),
      recentOrders: recentOrders.map((o) => ({
        ...o,
        totalAmount: Number(o.totalAmount),
      })),
      recentPaymentFailures: recentPaymentFailures.map((p) => ({
        id: p.id,
        orderId: p.orderId,
        orderNumber: p.order.orderNumber,
        amount: Number(p.amount),
        provider: p.provider,
        failureReason: p.failureReason,
        createdAt: p.createdAt,
      })),
      recentAuditLogs,
    };
  }

  /**
   * Marketplace Reports & Analytics with explicit financial definitions.
   */
  async getMarketplaceReports(query: AdminDateRangeQueryDto) {
    const bounds = this.resolveDateRange(query);

    const [
      orders,
      paymentsAgg,
      refundsAgg,
      commissionAgg,
      pendingSettlementsAgg,
      completedSettlementsAgg,
      newCustomersCount,
      newSellersCount,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: { createdAt: { gte: bounds.from, lte: bounds.to } },
        select: {
          id: true,
          sellerId: true,
          storeNameSnapshot: true,
          status: true,
          couponId: true,
          discountAmount: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              mrp: true,
              quantity: true,
              totalAmount: true,
              sellerProduct: {
                select: {
                  product: { select: { category: { select: { name: true } } } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.aggregate({
        where: {
          status: { in: [PaymentStatus.CAPTURED, PaymentStatus.SUCCESS] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.refund.aggregate({
        where: {
          status: { in: [RefundStatus.PROCESSED, RefundStatus.COMPLETED] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.commissionRecord.aggregate({
        where: { createdAt: { gte: bounds.from, lte: bounds.to } },
        _sum: { commissionAmount: true, taxOnCommission: true, netSellerPayable: true },
      }),
      this.prisma.settlement.aggregate({
        where: {
          status: { in: [SettlementStatus.PENDING, SettlementStatus.PROCESSING, SettlementStatus.ON_HOLD] },
        },
        _sum: { netAmount: true },
      }),
      this.prisma.settlement.aggregate({
        where: {
          status: SettlementStatus.COMPLETED,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { netAmount: true },
      }),
      this.prisma.user.count({
        where: {
          createdAt: { gte: bounds.from, lte: bounds.to },
          userRoles: { some: { role: { roleType: UserRoleType.CUSTOMER } } },
        },
      }),
      this.prisma.seller.count({
        where: { createdAt: { gte: bounds.from, lte: bounds.to } },
      }),
    ]);

    let grossOrderValuePaise = 0;
    let platformFundedDiscountsPaise = 0;
    let sellerFundedDiscountsPaise = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;

    const dailyMap = new Map<string, { date: string; orders: number; grossOrderValue: number }>();
    const sellerMap = new Map<string, { sellerId: string; storeName: string; orders: number; grossPaise: number }>();
    const categoryMap = new Map<string, { categoryName: string; unitsSold: number; revenuePaise: number }>();

    for (const o of orders) {
      if (
        o.status === OrderStatus.CANCELLED ||
        o.status === OrderStatus.REJECTED ||
        o.status === OrderStatus.FAILED
      ) {
        cancelledOrders += 1;
        continue;
      }
      if (o.status === OrderStatus.DELIVERED) {
        completedOrders += 1;
      }

      const grossP = toPaise(o.totalAmount);
      grossOrderValuePaise += grossP;

      if (o.couponId) {
        platformFundedDiscountsPaise += toPaise(o.discountAmount);
      }

      const dateKey = this.toIstDateKey(o.createdAt);
      const dayBucket = dailyMap.get(dateKey) ?? { date: dateKey, orders: 0, grossOrderValue: 0 };
      dayBucket.orders += 1;
      dayBucket.grossOrderValue = fromPaise(toPaise(dayBucket.grossOrderValue) + grossP);
      dailyMap.set(dateKey, dayBucket);

      const sBucket = sellerMap.get(o.sellerId) ?? {
        sellerId: o.sellerId,
        storeName: o.storeNameSnapshot || 'Store',
        orders: 0,
        grossPaise: 0,
      };
      sBucket.orders += 1;
      sBucket.grossPaise += grossP;
      sellerMap.set(o.sellerId, sBucket);

      for (const item of o.items) {
        const netP = toPaise(item.totalAmount);
        const mrpP = item.mrp ? toPaise(item.mrp) * item.quantity : netP;
        sellerFundedDiscountsPaise += Math.max(0, mrpP - netP);

        const catName = item.sellerProduct?.product?.category?.name ?? 'Uncategorized';
        const cBucket = categoryMap.get(catName) ?? {
          categoryName: catName,
          unitsSold: 0,
          revenuePaise: 0,
        };
        cBucket.unitsSold += item.quantity;
        cBucket.revenuePaise += netP;
        categoryMap.set(catName, cBucket);
      }
    }

    const successfulCollectionsPaise = toPaise(paymentsAgg._sum.amount);
    const refundsTotalPaise = toPaise(refundsAgg._sum.amount);
    const commissionRevenuePaise =
      toPaise(commissionAgg._sum.commissionAmount) + toPaise(commissionAgg._sum.taxOnCommission);

    return {
      dateRange: {
        range: bounds.range,
        from: bounds.from.toISOString(),
        to: bounds.to.toISOString(),
        fromIstDate: bounds.fromIstDate,
        toIstDate: bounds.toIstDate,
        timezone: bounds.timezone,
      },
      summary: {
        totalOrders: orders.length,
        completedOrders,
        cancelledOrders,
        grossOrderValue: fromPaise(grossOrderValuePaise),
        successfulCollections: fromPaise(successfulCollectionsPaise),
        refundsTotal: fromPaise(refundsTotalPaise),
        netCollectedAmount: fromPaise(Math.max(0, successfulCollectionsPaise - refundsTotalPaise)),
        platformFundedDiscounts: fromPaise(platformFundedDiscountsPaise),
        sellerFundedDiscounts: fromPaise(sellerFundedDiscountsPaise),
        commissionRevenue: fromPaise(commissionRevenuePaise),
        sellerEarnings: fromPaise(toPaise(commissionAgg._sum.netSellerPayable)),
        pendingSettlements: fromPaise(toPaise(pendingSettlementsAgg._sum.netAmount)),
        completedSettlements: fromPaise(toPaise(completedSettlementsAgg._sum.netAmount)),
        newCustomersCount,
        newSellersCount,
      },
      dailySeries: Array.from(dailyMap.values()),
      topSellers: Array.from(sellerMap.values())
        .sort((a, b) => b.grossPaise - a.grossPaise)
        .slice(0, 10)
        .map((s) => ({
          sellerId: s.sellerId,
          storeName: s.storeName,
          orders: s.orders,
          grossSales: fromPaise(s.grossPaise),
        })),
      topCategories: Array.from(categoryMap.values())
        .sort((a, b) => b.revenuePaise - a.revenuePaise)
        .slice(0, 10)
        .map((c) => ({
          categoryName: c.categoryName,
          unitsSold: c.unitsSold,
          revenue: fromPaise(c.revenuePaise),
        })),
    };
  }

  /**
   * Bounded CSV export of marketplace orders (max 1,000 rows, formula-safe, no PII).
   */
  async exportOrdersCsv(query: AdminDateRangeQueryDto): Promise<string> {
    const bounds = this.resolveDateRange(query);
    const orders = await this.prisma.order.findMany({
      where: { createdAt: { gte: bounds.from, lte: bounds.to } },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: {
        orderNumber: true,
        storeNameSnapshot: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        subtotal: true,
        discountAmount: true,
        deliveryFee: true,
        totalAmount: true,
        createdAt: true,
      },
    });

    const header = [
      'Order Number',
      'Date (IST)',
      'Store',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Subtotal (INR)',
      'Discount (INR)',
      'Delivery Fee (INR)',
      'Total (INR)',
    ].join(',');

    const rows = orders.map((o) => {
      const istDate = new Date(o.createdAt.getTime() + IST_OFFSET_MS)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19);
      return [
        escapeCsvCell(o.orderNumber),
        escapeCsvCell(istDate),
        escapeCsvCell(o.storeNameSnapshot || 'Store'),
        escapeCsvCell(o.status),
        escapeCsvCell(o.paymentMethod),
        escapeCsvCell(o.paymentStatus),
        escapeCsvCell(Number(o.subtotal).toFixed(2)),
        escapeCsvCell(Number(o.discountAmount).toFixed(2)),
        escapeCsvCell(Number(o.deliveryFee).toFixed(2)),
        escapeCsvCell(Number(o.totalAmount).toFixed(2)),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  /**
   * Paginated customer listing with masked phone numbers.
   */
  async listCustomers(query: AdminCustomersQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      userRoles: { some: { role: { roleType: UserRoleType.CUSTOMER } } },
      ...(query.status ? { status: query.status } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { name: { contains: query.search.trim(), mode: 'insensitive' } },
              { email: { contains: query.search.trim(), mode: 'insensitive' } },
              { phone: { contains: query.search.trim() } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phoneMasked: maskPhone(u.phone),
        status: u.status,
        totalOrders: u._count.orders,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /**
   * Customer detail view (redacts sensitive credentials, includes order/refund/review summaries).
   */
  async getCustomerDetail(customerId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        userRoles: { select: { role: { select: { roleType: true, name: true } } } },
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            totalAmount: true,
            storeNameSnapshot: true,
            createdAt: true,
          },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            rating: true,
            status: true,
            comment: true,
            createdAt: true,
            product: { select: { name: true } },
          },
        },
        _count: { select: { addresses: true, orders: true, reviews: true } },
      },
    });

    if (!user) {
      throw new NotFoundException('Customer not found');
    }

    const [refundsAgg, recentAudit] = await Promise.all([
      this.prisma.refund.aggregate({
        where: { order: { customerId } },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: 'User', entityId: customerId },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          action: true,
          newValues: true,
          createdAt: true,
          actor: { select: { name: true } },
        },
      }),
    ]);

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phoneMasked: maskPhone(user.phone),
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      roles: user.userRoles.map((ur) => ur.role.roleType || ur.role.name),
      counts: {
        addresses: user._count.addresses,
        orders: user._count.orders,
        reviews: user._count.reviews,
        refunds: refundsAgg._count.id,
        refundedAmount: fromPaise(toPaise(refundsAgg._sum.amount)),
      },
      recentOrders: user.orders.map((o) => ({
        ...o,
        totalAmount: Number(o.totalAmount),
      })),
      recentReviews: user.reviews,
      auditHistory: recentAudit,
    };
  }

  /**
   * Suspend a customer account with mandatory reason, session revocation, and transactional audit log.
   */
  async suspendCustomer(customerId: string, adminUserId: string, dto: AdminCustomerActionDto) {
    if (customerId === adminUserId) {
      throw new ForbiddenException('You cannot suspend your own account');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: customerId },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) {
      throw new NotFoundException('Customer not found');
    }

    const isPrivileged = target.userRoles.some(
      (ur) =>
        ur.role.roleType === UserRoleType.ADMIN || ur.role.roleType === UserRoleType.SUPER_ADMIN,
    );
    if (isPrivileged) {
      throw new ForbiddenException('Cannot suspend an administrative account via customer management');
    }
    if (target.status === UserStatus.SUSPENDED) {
      throw new BadRequestException('Customer account is already suspended');
    }

    const previousStatus = target.status;

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: customerId },
        data: { status: UserStatus.SUSPENDED },
        select: { id: true, name: true, email: true, status: true },
      });

      await tx.session.updateMany({
        where: { userId: customerId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: adminUserId,
          action: 'CUSTOMER_SUSPENDED',
          entityType: 'User',
          entityId: customerId,
          oldValues: { status: previousStatus },
          newValues: { status: UserStatus.SUSPENDED, reason: dto.reason },
        },
      });

      await tx.adminActivityLog.create({
        data: {
          adminUserId,
          action: 'CUSTOMER_SUSPENDED',
          module: 'CUSTOMERS',
          description: `Suspended customer ${target.email}: ${dto.reason}`,
          metadata: { customerId, reason: dto.reason },
        },
      });

      return user;
    });

    return updated;
  }

  /**
   * Reactivate a suspended customer account with mandatory reason and transactional audit log.
   */
  async reactivateCustomer(customerId: string, adminUserId: string, dto: AdminCustomerActionDto) {
    const target = await this.prisma.user.findUnique({ where: { id: customerId } });
    if (!target) {
      throw new NotFoundException('Customer not found');
    }
    if (target.status === UserStatus.ACTIVE) {
      throw new BadRequestException('Customer account is already active');
    }

    const previousStatus = target.status;

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: customerId },
        data: { status: UserStatus.ACTIVE },
        select: { id: true, name: true, email: true, status: true },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: adminUserId,
          action: 'CUSTOMER_REACTIVATED',
          entityType: 'User',
          entityId: customerId,
          oldValues: { status: previousStatus },
          newValues: { status: UserStatus.ACTIVE, reason: dto.reason },
        },
      });

      await tx.adminActivityLog.create({
        data: {
          adminUserId,
          action: 'CUSTOMER_REACTIVATED',
          module: 'CUSTOMERS',
          description: `Reactivated customer ${target.email}: ${dto.reason}`,
          metadata: { customerId, reason: dto.reason },
        },
      });

      return user;
    });
  }

  /**
   * Read-only paginated AuditLog viewer with sensitive field redaction.
   */
  async listAuditLogs(query: AdminAuditLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: query.action } : {}),
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(query.to) } : {}),
            },
          }
        : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { action: { contains: query.search.trim(), mode: 'insensitive' } },
              { entityType: { contains: query.search.trim(), mode: 'insensitive' } },
              { entityId: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          actor: { select: { id: true, name: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        oldValues: redactMetadata(item.oldValues),
        newValues: redactMetadata(item.newValues),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getAuditLogDetail(id: string) {
    const item = await this.prisma.auditLog.findUnique({
      where: { id },
      include: { actor: { select: { id: true, name: true, email: true } } },
    });
    if (!item) {
      throw new NotFoundException('Audit log record not found');
    }
    return {
      ...item,
      oldValues: redactMetadata(item.oldValues),
      newValues: redactMetadata(item.newValues),
    };
  }

  /**
   * List non-secret database-backed PlatformSetting records.
   */
  async listPlatformSettings() {
    const settings = await this.prisma.platformSetting.findMany({
      orderBy: { key: 'asc' },
    });
    return settings.filter((s) => !SENSITIVE_KEY_PATTERN.test(s.key));
  }

  /**
   * Update an approved PlatformSetting with strict secret-key protection & transactional audit log.
   */
  async updatePlatformSetting(key: string, adminUserId: string, dto: UpdatePlatformSettingDto) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      throw new ForbiddenException('Secret or credential keys cannot be modified via dashboard');
    }
    if (!/^[a-z0-9_.-]{2,64}$/i.test(key)) {
      throw new BadRequestException('Invalid platform setting key format');
    }

    const existing = await this.prisma.platformSetting.findUnique({ where: { key } });

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.platformSetting.upsert({
        where: { key },
        update: {
          value: dto.value as Prisma.InputJsonValue,
          description: dto.description ?? existing?.description,
          updatedBy: adminUserId,
        },
        create: {
          key,
          value: dto.value as Prisma.InputJsonValue,
          description: dto.description || null,
          updatedBy: adminUserId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: adminUserId,
          action: 'PLATFORM_SETTING_UPDATED',
          entityType: 'PlatformSetting',
          entityId: updated.id,
          oldValues: existing ? { key, value: existing.value } : undefined,
          newValues: { key, value: dto.value as Prisma.InputJsonValue, reason: dto.reason },
        },
      });

      await tx.adminActivityLog.create({
        data: {
          adminUserId,
          action: 'PLATFORM_SETTING_UPDATED',
          module: 'PLATFORM_SETTINGS',
          description: `Updated setting '${key}': ${dto.reason}`,
          metadata: { key, reason: dto.reason },
        },
      });

      return updated;
    });
  }
}
