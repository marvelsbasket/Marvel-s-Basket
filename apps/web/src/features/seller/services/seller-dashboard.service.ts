import { apiClient } from '@/lib/api';
import { ENDPOINTS } from '@/lib/api/endpoints';

export type DashboardDateRange =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'prev_month'
  | 'custom';

export interface DateRangeParams {
  range?: DashboardDateRange;
  from?: string;
  to?: string;
}

export interface SellerDashboardOverview {
  store: {
    id: string;
    name: string;
    status: string;
    category: string | null;
    logoUrl: string | null;
    city: string | null;
  };
  dateRange: {
    range: DashboardDateRange;
    from: string;
    to: string;
    fromIstDate: string;
    toIstDate: string;
    timezone: string;
  };
  metrics: {
    todayOrders: number;
    pendingOrders: number;
    actionRequiredOrders: number;
    todaySales: number;
    periodGrossOrderValue: number;
    periodNetSales: number;
    periodOrdersCount: number;
    totalListings: number;
    activeListings: number;
    lowStockCount: number;
    outOfStockCount: number;
    pendingFulfillmentCount: number;
    pendingSettlementAmount: number;
    unreadNotificationCount: number;
  };
  salesTrend: Array<{
    date: string;
    orders: number;
    grossSales: number;
    netSales: number;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    totalAmount: number;
    itemsCount: number;
    createdAt: string;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    variantName: string | null;
    unitsSold: number;
    revenue: number;
  }>;
  lowStockAlerts: Array<{
    listingId: string;
    productName: string;
    variantName: string | null;
    sku: string | null;
    availableQuantity: number;
    lowStockThreshold: number;
    status: string;
  }>;
  recentInventoryChanges: Array<{
    id: string;
    type: string;
    quantity: number;
    stockBefore: number;
    stockAfter: number;
    note: string | null;
    productName: string;
    variantName: string | null;
    createdAt: string;
  }>;
  recentSettlements: Array<{
    id: string;
    settlementNumber: string;
    netAmount: number;
    status: string;
    periodStart: string;
    periodEnd: string;
    createdAt: string;
  }>;
  recentNotifications: Array<{
    id: string;
    type: string;
    priority: string;
    title: string;
    message: string;
    actionUrl: string | null;
    isRead: boolean;
    createdAt: string;
  }>;
}

export interface SellerSalesAnalytics {
  dateRange: {
    range: DashboardDateRange;
    from: string;
    to: string;
    fromIstDate: string;
    toIstDate: string;
    timezone: string;
  };
  summary: {
    grossOrderValue: number;
    netSales: number;
    sellerFundedDiscounts: number;
    platformFundedDiscounts: number;
    refundedValue: number;
    commissionAmount: number;
    taxOnCommission: number;
    netSellerEarnings: number;
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
    unitsSold: number;
  };
  salesByDate: Array<{
    date: string;
    orders: number;
    grossOrderValue: number;
    netSales: number;
    unitsSold: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    variantName: string | null;
    unitsSold: number;
    grossRevenue: number;
    netRevenue: number;
  }>;
  salesByCategory: Array<{
    categoryName: string;
    unitsSold: number;
    revenue: number;
  }>;
}

export interface SellerEarningsSummary {
  dateRange: {
    range: DashboardDateRange;
    from: string;
    to: string;
    timezone: string;
  };
  hasFinalizedCommission: boolean;
  grossSales: number;
  commissionDeductions: number;
  taxOnCommission: number;
  sellerFundedDiscounts: number;
  platformFundedPromotions: number;
  refundAdjustments: number;
  otherAdjustments: number;
  netSellerEarnings: number;
  pendingSettlement: number;
  settledAmount: number;
  currentLedgerBalance: number;
}

export interface SellerLedgerTransaction {
  id: string;
  orderId: string | null;
  orderNumber: string | null;
  entryType: string;
  amount: number;
  balanceAfter: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

export interface SellerSettlement {
  id: string;
  settlementNumber: string;
  grossAmount: number;
  commissionAmount: number;
  refundDeductions: number;
  otherAdjustments: number;
  netAmount: number;
  status: string;
  holdReason: string | null;
  payoutMethod: string | null;
  utrNumber: string | null;
  periodStart: string;
  periodEnd: string;
  initiatedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface SellerSettlementDetail extends SellerSettlement {
  items: Array<{
    id: string;
    amount: number;
    entryType: string;
    description: string;
    orderNumber: string | null;
    createdAt: string;
  }>;
}

function buildRangeQuery(params?: DateRangeParams): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  if (params.range) qs.set('range', params.range);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export class SellerDashboardService {
  static async getOverview(params?: DateRangeParams): Promise<SellerDashboardOverview> {
    const res = await apiClient.get<SellerDashboardOverview>(
      `${ENDPOINTS.SELLER_DASHBOARD.OVERVIEW}${buildRangeQuery(params)}`,
    );
    return res.data!;
  }

  static async getSalesAnalytics(params?: DateRangeParams): Promise<SellerSalesAnalytics> {
    const res = await apiClient.get<SellerSalesAnalytics>(
      `${ENDPOINTS.SELLER_DASHBOARD.ANALYTICS_SALES}${buildRangeQuery(params)}`,
    );
    return res.data!;
  }

  static getOrdersExportUrl(params?: DateRangeParams): string {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
    return `${baseUrl}${ENDPOINTS.SELLER_DASHBOARD.ANALYTICS_EXPORT}${buildRangeQuery(params)}`;
  }

  static async getEarningsSummary(params?: DateRangeParams): Promise<SellerEarningsSummary> {
    const res = await apiClient.get<SellerEarningsSummary>(
      `${ENDPOINTS.SELLER_DASHBOARD.EARNINGS_SUMMARY}${buildRangeQuery(params)}`,
    );
    return res.data!;
  }

  static async getLedgerTransactions(params?: {
    page?: number;
    limit?: number;
    entryType?: string;
  }): Promise<{
    items: SellerLedgerTransaction[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.entryType) qs.set('entryType', params.entryType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{
      items: SellerLedgerTransaction[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(`${ENDPOINTS.SELLER_DASHBOARD.EARNINGS_TRANSACTIONS}${suffix}`);
    return res.data!;
  }

  static async getSettlements(params?: {
    page?: number;
    limit?: number;
    status?: string;
  }): Promise<{
    items: SellerSettlement[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{
      items: SellerSettlement[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(`${ENDPOINTS.SELLER_DASHBOARD.SETTLEMENTS}${suffix}`);
    return res.data!;
  }

  static async getSettlementDetail(settlementId: string): Promise<SellerSettlementDetail> {
    const res = await apiClient.get<SellerSettlementDetail>(
      ENDPOINTS.SELLER_DASHBOARD.SETTLEMENT_DETAIL(settlementId),
    );
    return res.data!;
  }
}
