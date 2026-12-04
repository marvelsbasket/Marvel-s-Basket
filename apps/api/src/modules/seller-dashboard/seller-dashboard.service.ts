import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  SellerProductStatus,
  SellerStatus,
  SettlementStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  DashboardDateRange,
  SellerDateRangeQueryDto,
  SellerSettlementsQueryDto,
  SellerTransactionsQueryDto,
} from './dto/seller-dashboard-query.dto';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const EXCLUDED_SALES_ORDER_STATUSES = new Set<OrderStatus>([
  OrderStatus.CANCELLED,
  OrderStatus.REJECTED,
  OrderStatus.FAILED,
  OrderStatus.REFUNDED,
]);

const ACTION_REQUIRED_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
  OrderStatus.PACKED,
];

function toPaise(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Math.round(Number(val) * 100);
}

function fromPaise(paise: number): number {
  return Number((paise / 100).toFixed(2));
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

@Injectable()
export class SellerDashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolve the authenticated user's authorized, active seller store.
   * Rejects non-sellers, unapproved/suspended sellers, and admins without a store.
   */
  async resolveAuthorizedSeller(userId: string) {
    const seller = await this.prisma.seller.findUnique({
      where: { ownerUserId: userId },
      select: {
        id: true,
        ownerUserId: true,
        businessName: true,
        storeDisplayName: true,
        storeCategory: true,
        status: true,
        profile: {
          select: {
            logoUrl: true,
            openingTime: true,
            closingTime: true,
            weeklyOffDays: true,
            city: true,
          },
        },
      },
    });

    if (!seller) {
      throw new ForbiddenException({
        code: 'SELLER_ACCOUNT_NOT_FOUND',
        message: 'No seller store is associated with this account.',
      });
    }

    if (seller.status !== SellerStatus.APPROVED_ACTIVE && seller.status !== SellerStatus.APPROVED) {
      throw new ForbiddenException({
        code: 'SELLER_NOT_ACTIVE',
        message: `Store is currently ${seller.status}. Only approved active sellers can access operational dashboard features.`,
        sellerStatus: seller.status,
      });
    }

    return seller;
  }

  /**
   * Compute UTC start/end Date bounds for IST (Asia/Kolkata) calendar ranges.
   */
  resolveDateRange(query: SellerDateRangeQueryDto): {
    range: DashboardDateRange;
    from: Date;
    to: Date;
    fromIstDate: string;
    toIstDate: string;
  } {
    const range = query.range ?? DashboardDateRange.LAST_7_DAYS;
    const nowUtc = new Date();
    const nowIst = new Date(nowUtc.getTime() + IST_OFFSET_MS);

    const istYear = nowIst.getUTCFullYear();
    const istMonth = nowIst.getUTCMonth();
    const istDay = nowIst.getUTCDate();

    const startOfTodayUtc = new Date(Date.UTC(istYear, istMonth, istDay) - IST_OFFSET_MS);
    const endOfTodayUtc = new Date(startOfTodayUtc.getTime() + DAY_MS - 1);

    let from: Date;
    let to: Date = endOfTodayUtc;

    switch (range) {
      case DashboardDateRange.TODAY:
        from = startOfTodayUtc;
        break;
      case DashboardDateRange.YESTERDAY:
        from = new Date(startOfTodayUtc.getTime() - DAY_MS);
        to = new Date(startOfTodayUtc.getTime() - 1);
        break;
      case DashboardDateRange.LAST_7_DAYS:
        from = new Date(startOfTodayUtc.getTime() - 6 * DAY_MS);
        break;
      case DashboardDateRange.LAST_30_DAYS:
        from = new Date(startOfTodayUtc.getTime() - 29 * DAY_MS);
        break;
      case DashboardDateRange.THIS_MONTH:
        from = new Date(Date.UTC(istYear, istMonth, 1) - IST_OFFSET_MS);
        break;
      case DashboardDateRange.PREV_MONTH: {
        const prevMonthStart = new Date(Date.UTC(istYear, istMonth - 1, 1) - IST_OFFSET_MS);
        const thisMonthStart = new Date(Date.UTC(istYear, istMonth, 1) - IST_OFFSET_MS);
        from = prevMonthStart;
        to = new Date(thisMonthStart.getTime() - 1);
        break;
      }
      case DashboardDateRange.CUSTOM: {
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
    };
  }

  private toIstDateKey(date: Date): string {
    const ist = new Date(date.getTime() + IST_OFFSET_MS);
    return ist.toISOString().slice(0, 10);
  }

  private isRecognizedSale(order: {
    status: OrderStatus;
    paymentMethod: string;
    paymentStatus: PaymentStatus;
  }): boolean {
    if (EXCLUDED_SALES_ORDER_STATUSES.has(order.status)) {
      return false;
    }
    // For online Razorpay orders, only count once payment is authorized/captured/success
    if (
      order.paymentMethod === 'RAZORPAY' &&
      order.paymentStatus !== PaymentStatus.CAPTURED &&
      order.paymentStatus !== PaymentStatus.SUCCESS &&
      order.paymentStatus !== PaymentStatus.AUTHORIZED
    ) {
      return false;
    }
    return true;
  }

  /**
   * Seller Dashboard Overview KPIs & operational widgets.
   */
  async getOverview(userId: string, query: SellerDateRangeQueryDto) {
    const seller = await this.resolveAuthorizedSeller(userId);
    const bounds = this.resolveDateRange(query);

    const nowIst = new Date(Date.now() + IST_OFFSET_MS);
    const todayStartUtc = new Date(
      Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()) - IST_OFFSET_MS,
    );

    const [
      periodOrders,
      todayOrdersList,
      pendingOrdersCount,
      actionRequiredCount,
      pendingFulfillmentCount,
      recentOrders,
      listings,
      pendingSettlements,
      recentSettlements,
      recentInventoryChanges,
      recentNotifications,
      unreadNotificationCount,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          sellerId: seller.id,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          subtotal: true,
          discountAmount: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              productIdSnapshot: true,
              productNameSnapshot: true,
              variantNameSnapshot: true,
              quantity: true,
              totalAmount: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.order.findMany({
        where: {
          sellerId: seller.id,
          createdAt: { gte: todayStartUtc },
        },
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          subtotal: true,
          totalAmount: true,
        },
      }),
      this.prisma.order.count({
        where: { sellerId: seller.id, status: OrderStatus.PENDING },
      }),
      this.prisma.order.count({
        where: { sellerId: seller.id, status: { in: ACTION_REQUIRED_ORDER_STATUSES } },
      }),
      this.prisma.order.count({
        where: {
          sellerId: seller.id,
          status: { in: [OrderStatus.CONFIRMED, OrderStatus.PACKED] },
        },
      }),
      this.prisma.order.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          totalAmount: true,
          createdAt: true,
          _count: { select: { items: true } },
        },
      }),
      this.prisma.sellerProduct.findMany({
        where: { sellerId: seller.id, deletedAt: null },
        select: {
          id: true,
          status: true,
          sellingPrice: true,
          product: { select: { name: true } },
          variant: { select: { name: true, sku: true } },
          inventory: {
            select: {
              stockOnHand: true,
              availableQuantity: true,
              reservedQuantity: true,
              lowStockThreshold: true,
              updatedAt: true,
            },
          },
        },
      }),
      this.prisma.settlement.aggregate({
        where: {
          sellerId: seller.id,
          status: {
            in: [SettlementStatus.PENDING, SettlementStatus.PROCESSING, SettlementStatus.ON_HOLD],
          },
        },
        _sum: { netAmount: true },
      }),
      this.prisma.settlement.findMany({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          settlementNumber: true,
          netAmount: true,
          status: true,
          periodStart: true,
          periodEnd: true,
          createdAt: true,
        },
      }),
      this.prisma.inventoryTransaction.findMany({
        where: { inventory: { sellerProduct: { sellerId: seller.id } } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          type: true,
          quantity: true,
          stockBefore: true,
          stockAfter: true,
          note: true,
          createdAt: true,
          inventory: {
            select: {
              sellerProduct: {
                select: {
                  product: { select: { name: true } },
                  variant: { select: { name: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.notification.findMany({
        where: { userId, dismissedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          type: true,
          priority: true,
          title: true,
          message: true,
          actionUrl: true,
          isRead: true,
          createdAt: true,
        },
      }),
      this.prisma.notification.count({
        where: { userId, isRead: false, dismissedAt: null },
      }),
    ]);

    let todaySalesPaise = 0;
    for (const o of todayOrdersList) {
      if (this.isRecognizedSale(o)) {
        todaySalesPaise += toPaise(o.subtotal);
      }
    }

    let periodGrossPaise = 0;
    let periodNetSalesPaise = 0;
    const trendMap = new Map<string, { date: string; orders: number; grossSales: number; netSales: number }>();
    const productAgg = new Map<
      string,
      { productId: string; name: string; variantName: string | null; unitsSold: number; revenuePaise: number }
    >();

    for (const o of periodOrders) {
      const dateKey = this.toIstDateKey(o.createdAt);
      const bucket = trendMap.get(dateKey) ?? {
        date: dateKey,
        orders: 0,
        grossSales: 0,
        netSales: 0,
      };
      bucket.orders += 1;

      if (this.isRecognizedSale(o)) {
        const subP = toPaise(o.subtotal);
        const totP = toPaise(o.totalAmount);
        periodGrossPaise += totP;
        periodNetSalesPaise += subP;
        bucket.grossSales = fromPaise(toPaise(bucket.grossSales) + totP);
        bucket.netSales = fromPaise(toPaise(bucket.netSales) + subP);

        for (const item of o.items) {
          const key = `${item.productIdSnapshot ?? item.productNameSnapshot}:${item.variantNameSnapshot ?? ''}`;
          const existing = productAgg.get(key) ?? {
            productId: item.productIdSnapshot ?? key,
            name: item.productNameSnapshot,
            variantName: item.variantNameSnapshot,
            unitsSold: 0,
            revenuePaise: 0,
          };
          existing.unitsSold += item.quantity;
          existing.revenuePaise += toPaise(item.totalAmount);
          productAgg.set(key, existing);
        }
      }

      trendMap.set(dateKey, bucket);
    }

    const totalListings = listings.length;
    const activeListings = listings.filter((l) => l.status === SellerProductStatus.ACTIVE).length;
    const lowStockAlerts: Array<{
      listingId: string;
      productName: string;
      variantName: string | null;
      sku: string | null;
      availableQuantity: number;
      lowStockThreshold: number;
      status: SellerProductStatus;
    }> = [];
    let lowStockCount = 0;
    let outOfStockCount = 0;

    for (const l of listings) {
      const avail = l.inventory?.availableQuantity ?? 0;
      const threshold = l.inventory?.lowStockThreshold ?? 5;
      if (avail <= 0 || l.status === SellerProductStatus.OUT_OF_STOCK) {
        outOfStockCount += 1;
        lowStockAlerts.push({
          listingId: l.id,
          productName: l.product.name,
          variantName: l.variant?.name ?? null,
          sku: l.variant?.sku ?? null,
          availableQuantity: avail,
          lowStockThreshold: threshold,
          status: l.status,
        });
      } else if (avail <= threshold) {
        lowStockCount += 1;
        lowStockAlerts.push({
          listingId: l.id,
          productName: l.product.name,
          variantName: l.variant?.name ?? null,
          sku: l.variant?.sku ?? null,
          availableQuantity: avail,
          lowStockThreshold: threshold,
          status: l.status,
        });
      }
    }

    lowStockAlerts.sort((a, b) => a.availableQuantity - b.availableQuantity);

    const topProducts = Array.from(productAgg.values())
      .sort((a, b) => b.revenuePaise - a.revenuePaise)
      .slice(0, 5)
      .map((p) => ({
        productId: p.productId,
        name: p.name,
        variantName: p.variantName,
        unitsSold: p.unitsSold,
        revenue: fromPaise(p.revenuePaise),
      }));

    return {
      store: {
        id: seller.id,
        name: seller.storeDisplayName || seller.businessName,
        status: seller.status,
        category: seller.storeCategory,
        logoUrl: seller.profile?.logoUrl ?? null,
        city: seller.profile?.city ?? null,
      },
      dateRange: {
        range: bounds.range,
        from: bounds.from.toISOString(),
        to: bounds.to.toISOString(),
        fromIstDate: bounds.fromIstDate,
        toIstDate: bounds.toIstDate,
        timezone: 'Asia/Kolkata',
      },
      metrics: {
        todayOrders: todayOrdersList.length,
        pendingOrders: pendingOrdersCount,
        actionRequiredOrders: actionRequiredCount,
        todaySales: fromPaise(todaySalesPaise),
        periodGrossOrderValue: fromPaise(periodGrossPaise),
        periodNetSales: fromPaise(periodNetSalesPaise),
        periodOrdersCount: periodOrders.length,
        totalListings,
        activeListings,
        lowStockCount,
        outOfStockCount,
        pendingFulfillmentCount,
        pendingSettlementAmount: fromPaise(toPaise(pendingSettlements._sum.netAmount)),
        unreadNotificationCount,
      },
      salesTrend: Array.from(trendMap.values()),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        totalAmount: Number(o.totalAmount),
        itemsCount: o._count.items,
        createdAt: o.createdAt,
      })),
      topProducts,
      lowStockAlerts: lowStockAlerts.slice(0, 6),
      recentInventoryChanges: recentInventoryChanges.map((t) => ({
        id: t.id,
        type: t.type,
        quantity: t.quantity,
        stockBefore: t.stockBefore,
        stockAfter: t.stockAfter,
        note: t.note,
        productName: t.inventory.sellerProduct.product.name,
        variantName: t.inventory.sellerProduct.variant?.name ?? null,
        createdAt: t.createdAt,
      })),
      recentSettlements: recentSettlements.map((s) => ({
        id: s.id,
        settlementNumber: s.settlementNumber,
        netAmount: Number(s.netAmount),
        status: s.status,
        periodStart: s.periodStart,
        periodEnd: s.periodEnd,
        createdAt: s.createdAt,
      })),
      recentNotifications,
    };
  }

  /**
   * Detailed Sales Analytics & Product/Category Performance.
   */
  async getSalesAnalytics(userId: string, query: SellerDateRangeQueryDto) {
    const seller = await this.resolveAuthorizedSeller(userId);
    const bounds = this.resolveDateRange(query);

    const [orders, commissionAgg, refundsAgg] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          sellerId: seller.id,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        select: {
          id: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          couponId: true,
          subtotal: true,
          discountAmount: true,
          totalAmount: true,
          createdAt: true,
          items: {
            select: {
              productIdSnapshot: true,
              productNameSnapshot: true,
              variantNameSnapshot: true,
              quantity: true,
              unitPrice: true,
              mrp: true,
              discountAmount: true,
              totalAmount: true,
              sellerProduct: {
                select: {
                  product: {
                    select: {
                      category: { select: { name: true } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.commissionRecord.aggregate({
        where: {
          sellerId: seller.id,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: {
          commissionAmount: true,
          taxOnCommission: true,
          netSellerPayable: true,
        },
      }),
      this.prisma.refund.aggregate({
        where: {
          order: { sellerId: seller.id },
          status: { in: [RefundStatus.PROCESSED, RefundStatus.COMPLETED] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
    ]);

    let grossOrderValuePaise = 0;
    let netSalesPaise = 0;
    let sellerFundedDiscountsPaise = 0;
    let platformFundedDiscountsPaise = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;
    let unitsSold = 0;

    const trendMap = new Map<
      string,
      { date: string; orders: number; grossOrderValue: number; netSales: number; unitsSold: number }
    >();
    const productMap = new Map<
      string,
      {
        productId: string;
        name: string;
        variantName: string | null;
        unitsSold: number;
        grossRevenuePaise: number;
        netRevenuePaise: number;
      }
    >();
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

      if (!this.isRecognizedSale(o)) {
        continue;
      }

      const grossP = toPaise(o.totalAmount);
      const subP = toPaise(o.subtotal);
      grossOrderValuePaise += grossP;
      netSalesPaise += subP;

      if (o.couponId) {
        platformFundedDiscountsPaise += toPaise(o.discountAmount);
      }

      const dateKey = this.toIstDateKey(o.createdAt);
      const bucket = trendMap.get(dateKey) ?? {
        date: dateKey,
        orders: 0,
        grossOrderValue: 0,
        netSales: 0,
        unitsSold: 0,
      };
      bucket.orders += 1;
      bucket.grossOrderValue = fromPaise(toPaise(bucket.grossOrderValue) + grossP);
      bucket.netSales = fromPaise(toPaise(bucket.netSales) + subP);

      for (const item of o.items) {
        unitsSold += item.quantity;
        bucket.unitsSold += item.quantity;

        const itemNetP = toPaise(item.totalAmount);
        const itemMrpP = item.mrp ? toPaise(item.mrp) * item.quantity : itemNetP;
        const itemSellerDiscountP = Math.max(0, itemMrpP - itemNetP);
        sellerFundedDiscountsPaise += itemSellerDiscountP;

        const pKey = `${item.productIdSnapshot ?? item.productNameSnapshot}:${item.variantNameSnapshot ?? ''}`;
        const pEntry = productMap.get(pKey) ?? {
          productId: item.productIdSnapshot ?? pKey,
          name: item.productNameSnapshot,
          variantName: item.variantNameSnapshot,
          unitsSold: 0,
          grossRevenuePaise: 0,
          netRevenuePaise: 0,
        };
        pEntry.unitsSold += item.quantity;
        pEntry.grossRevenuePaise += itemMrpP;
        pEntry.netRevenuePaise += itemNetP;
        productMap.set(pKey, pEntry);

        const catName = item.sellerProduct?.product?.category?.name ?? 'Uncategorized';
        const cEntry = categoryMap.get(catName) ?? {
          categoryName: catName,
          unitsSold: 0,
          revenuePaise: 0,
        };
        cEntry.unitsSold += item.quantity;
        cEntry.revenuePaise += itemNetP;
        categoryMap.set(catName, cEntry);
      }

      trendMap.set(dateKey, bucket);
    }

    const recognizedOrdersCount = orders.filter((o) => this.isRecognizedSale(o)).length;
    const refundedValuePaise = toPaise(refundsAgg._sum.amount);
    const commissionPaise = toPaise(commissionAgg._sum.commissionAmount);
    const taxOnCommissionPaise = toPaise(commissionAgg._sum.taxOnCommission);
    const finalizedNetPayablePaise = toPaise(commissionAgg._sum.netSellerPayable);

    return {
      dateRange: {
        range: bounds.range,
        from: bounds.from.toISOString(),
        to: bounds.to.toISOString(),
        fromIstDate: bounds.fromIstDate,
        toIstDate: bounds.toIstDate,
        timezone: 'Asia/Kolkata',
      },
      summary: {
        grossOrderValue: fromPaise(grossOrderValuePaise),
        netSales: fromPaise(netSalesPaise),
        sellerFundedDiscounts: fromPaise(sellerFundedDiscountsPaise),
        platformFundedDiscounts: fromPaise(platformFundedDiscountsPaise),
        refundedValue: fromPaise(refundedValuePaise),
        commissionAmount: fromPaise(commissionPaise),
        taxOnCommission: fromPaise(taxOnCommissionPaise),
        netSellerEarnings:
          finalizedNetPayablePaise > 0
            ? fromPaise(finalizedNetPayablePaise)
            : fromPaise(Math.max(0, netSalesPaise - refundedValuePaise - commissionPaise - taxOnCommissionPaise)),
        totalOrders: orders.length,
        completedOrders,
        cancelledOrders,
        averageOrderValue:
          recognizedOrdersCount > 0 ? fromPaise(Math.round(netSalesPaise / recognizedOrdersCount)) : 0,
        unitsSold,
      },
      salesByDate: Array.from(trendMap.values()),
      topProducts: Array.from(productMap.values())
        .sort((a, b) => b.netRevenuePaise - a.netRevenuePaise)
        .slice(0, 10)
        .map((p) => ({
          productId: p.productId,
          name: p.name,
          variantName: p.variantName,
          unitsSold: p.unitsSold,
          grossRevenue: fromPaise(p.grossRevenuePaise),
          netRevenue: fromPaise(p.netRevenuePaise),
        })),
      salesByCategory: Array.from(categoryMap.values())
        .sort((a, b) => b.revenuePaise - a.revenuePaise)
        .map((c) => ({
          categoryName: c.categoryName,
          unitsSold: c.unitsSold,
          revenue: fromPaise(c.revenuePaise),
        })),
    };
  }

  /**
   * Safe CSV export of seller's orders (bounded to 1,000 rows, no unauthorized customer PII).
   */
  async exportOrdersCsv(userId: string, query: SellerDateRangeQueryDto): Promise<string> {
    const seller = await this.resolveAuthorizedSeller(userId);
    const bounds = this.resolveDateRange(query);

    const orders = await this.prisma.order.findMany({
      where: {
        sellerId: seller.id,
        createdAt: { gte: bounds.from, lte: bounds.to },
      },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: {
        orderNumber: true,
        createdAt: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        subtotal: true,
        discountAmount: true,
        deliveryFee: true,
        totalAmount: true,
        _count: { select: { items: true } },
      },
    });

    const header = [
      'Order Number',
      'Date (IST)',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Items Count',
      'Subtotal (INR)',
      'Platform Discount (INR)',
      'Delivery Fee (INR)',
      'Total Amount (INR)',
    ].join(',');

    const rows = orders.map((o) => {
      const istDate = new Date(o.createdAt.getTime() + IST_OFFSET_MS)
        .toISOString()
        .replace('T', ' ')
        .slice(0, 19);
      return [
        escapeCsvCell(o.orderNumber),
        escapeCsvCell(istDate),
        escapeCsvCell(o.status),
        escapeCsvCell(o.paymentMethod),
        escapeCsvCell(o.paymentStatus),
        escapeCsvCell(o._count.items),
        escapeCsvCell(Number(o.subtotal).toFixed(2)),
        escapeCsvCell(Number(o.discountAmount).toFixed(2)),
        escapeCsvCell(Number(o.deliveryFee).toFixed(2)),
        escapeCsvCell(Number(o.totalAmount).toFixed(2)),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  /**
   * Seller Earnings Summary grounded in CommissionRecord, SellerLedgerEntry, Settlement, and Order snapshots.
   */
  async getEarningsSummary(userId: string, query: SellerDateRangeQueryDto) {
    const seller = await this.resolveAuthorizedSeller(userId);
    const bounds = this.resolveDateRange(query);

    const [
      deliveredOrders,
      commissionAgg,
      refundsAgg,
      ledgerEntries,
      settledAgg,
      pendingSettlementAgg,
      latestLedger,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          sellerId: seller.id,
          status: OrderStatus.DELIVERED,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        select: {
          subtotal: true,
          discountAmount: true,
          couponId: true,
          items: {
            select: {
              mrp: true,
              quantity: true,
              totalAmount: true,
            },
          },
        },
      }),
      this.prisma.commissionRecord.aggregate({
        where: {
          sellerId: seller.id,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: {
          grossItemAmount: true,
          commissionAmount: true,
          taxOnCommission: true,
          netSellerPayable: true,
        },
        _count: { id: true },
      }),
      this.prisma.refund.aggregate({
        where: {
          order: { sellerId: seller.id },
          status: { in: [RefundStatus.PROCESSED, RefundStatus.COMPLETED] },
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.sellerLedgerEntry.groupBy({
        by: ['entryType'],
        where: {
          sellerId: seller.id,
          createdAt: { gte: bounds.from, lte: bounds.to },
        },
        _sum: { amount: true },
      }),
      this.prisma.settlement.aggregate({
        where: {
          sellerId: seller.id,
          status: SettlementStatus.COMPLETED,
        },
        _sum: { netAmount: true },
      }),
      this.prisma.settlement.aggregate({
        where: {
          sellerId: seller.id,
          status: {
            in: [SettlementStatus.PENDING, SettlementStatus.PROCESSING, SettlementStatus.ON_HOLD],
          },
        },
        _sum: { netAmount: true },
      }),
      this.prisma.sellerLedgerEntry.findFirst({
        where: { sellerId: seller.id },
        orderBy: { createdAt: 'desc' },
        select: { balanceAfter: true },
      }),
    ]);

    let grossDeliveredSalesPaise = 0;
    let sellerFundedDiscountsPaise = 0;
    let platformFundedPromotionsPaise = 0;

    for (const o of deliveredOrders) {
      grossDeliveredSalesPaise += toPaise(o.subtotal);
      if (o.couponId) {
        platformFundedPromotionsPaise += toPaise(o.discountAmount);
      }
      for (const item of o.items) {
        const netP = toPaise(item.totalAmount);
        const mrpP = item.mrp ? toPaise(item.mrp) * item.quantity : netP;
        sellerFundedDiscountsPaise += Math.max(0, mrpP - netP);
      }
    }

    const commissionDeductionsPaise = toPaise(commissionAgg._sum.commissionAmount);
    const taxOnCommissionPaise = toPaise(commissionAgg._sum.taxOnCommission);
    const refundAdjustmentsPaise = toPaise(refundsAgg._sum.amount);

    const otherAdjustmentsPaise = ledgerEntries
      .filter((e) => e.entryType === 'ADJUSTMENT')
      .reduce((acc, e) => acc + toPaise(e._sum.amount), 0);

    const finalizedNetPayablePaise = toPaise(commissionAgg._sum.netSellerPayable);
    const hasFinalizedCommission = commissionAgg._count.id > 0;
    const netSellerEarningsPaise = hasFinalizedCommission
      ? finalizedNetPayablePaise - refundAdjustmentsPaise + otherAdjustmentsPaise
      : Math.max(
          0,
          grossDeliveredSalesPaise -
            commissionDeductionsPaise -
            taxOnCommissionPaise -
            refundAdjustmentsPaise +
            otherAdjustmentsPaise,
        );

    return {
      dateRange: {
        range: bounds.range,
        from: bounds.from.toISOString(),
        to: bounds.to.toISOString(),
        timezone: 'Asia/Kolkata',
      },
      hasFinalizedCommission,
      grossSales: fromPaise(grossDeliveredSalesPaise),
      commissionDeductions: fromPaise(commissionDeductionsPaise),
      taxOnCommission: fromPaise(taxOnCommissionPaise),
      sellerFundedDiscounts: fromPaise(sellerFundedDiscountsPaise),
      platformFundedPromotions: fromPaise(platformFundedPromotionsPaise),
      refundAdjustments: fromPaise(refundAdjustmentsPaise),
      otherAdjustments: fromPaise(otherAdjustmentsPaise),
      netSellerEarnings: fromPaise(netSellerEarningsPaise),
      pendingSettlement: fromPaise(toPaise(pendingSettlementAgg._sum.netAmount)),
      settledAmount: fromPaise(toPaise(settledAgg._sum.netAmount)),
      currentLedgerBalance: fromPaise(toPaise(latestLedger?.balanceAfter)),
    };
  }

  /**
   * Paginated SellerLedgerEntry history scoped strictly to the authenticated seller.
   */
  async getLedgerTransactions(userId: string, query: SellerTransactionsQueryDto) {
    const seller = await this.resolveAuthorizedSeller(userId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.SellerLedgerEntryWhereInput = {
      sellerId: seller.id,
      ...(query.entryType ? { entryType: query.entryType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.sellerLedgerEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          orderId: true,
          entryType: true,
          amount: true,
          balanceAfter: true,
          description: true,
          referenceId: true,
          createdAt: true,
          order: { select: { orderNumber: true } },
        },
      }),
      this.prisma.sellerLedgerEntry.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        orderId: item.orderId,
        orderNumber: item.order?.orderNumber ?? null,
        entryType: item.entryType,
        amount: Number(item.amount),
        balanceAfter: Number(item.balanceAfter),
        description: item.description,
        referenceId: item.referenceId,
        createdAt: item.createdAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Paginated Settlement history scoped strictly to the authenticated seller.
   */
  async getSettlements(userId: string, query: SellerSettlementsQueryDto) {
    const seller = await this.resolveAuthorizedSeller(userId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.SettlementWhereInput = {
      sellerId: seller.id,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.settlement.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          settlementNumber: true,
          grossAmount: true,
          commissionAmount: true,
          refundDeductions: true,
          otherAdjustments: true,
          netAmount: true,
          status: true,
          holdReason: true,
          payoutMethod: true,
          utrNumber: true,
          periodStart: true,
          periodEnd: true,
          initiatedAt: true,
          completedAt: true,
          createdAt: true,
        },
      }),
      this.prisma.settlement.count({ where }),
    ]);

    return {
      items: items.map((s) => ({
        ...s,
        grossAmount: Number(s.grossAmount),
        commissionAmount: Number(s.commissionAmount),
        refundDeductions: Number(s.refundDeductions),
        otherAdjustments: Number(s.otherAdjustments),
        netAmount: Number(s.netAmount),
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Single settlement detail with line items, strictly scoped to seller.id (IDOR-safe).
   */
  async getSettlementDetail(userId: string, settlementId: string) {
    const seller = await this.resolveAuthorizedSeller(userId);

    const settlement = await this.prisma.settlement.findFirst({
      where: { id: settlementId, sellerId: seller.id },
      include: {
        items: {
          include: {
            ledgerEntry: {
              select: {
                id: true,
                entryType: true,
                description: true,
                orderId: true,
                createdAt: true,
                order: { select: { orderNumber: true } },
              },
            },
          },
        },
      },
    });

    if (!settlement) {
      throw new NotFoundException('Settlement not found');
    }

    return {
      id: settlement.id,
      settlementNumber: settlement.settlementNumber,
      grossAmount: Number(settlement.grossAmount),
      commissionAmount: Number(settlement.commissionAmount),
      refundDeductions: Number(settlement.refundDeductions),
      otherAdjustments: Number(settlement.otherAdjustments),
      netAmount: Number(settlement.netAmount),
      status: settlement.status,
      holdReason: settlement.holdReason,
      payoutMethod: settlement.payoutMethod,
      utrNumber: settlement.utrNumber,
      periodStart: settlement.periodStart,
      periodEnd: settlement.periodEnd,
      initiatedAt: settlement.initiatedAt,
      completedAt: settlement.completedAt,
      createdAt: settlement.createdAt,
      items: settlement.items.map((item) => ({
        id: item.id,
        amount: Number(item.amount),
        entryType: item.ledgerEntry.entryType,
        description: item.ledgerEntry.description,
        orderNumber: item.ledgerEntry.order?.orderNumber ?? null,
        createdAt: item.ledgerEntry.createdAt,
      })),
    };
  }
}
