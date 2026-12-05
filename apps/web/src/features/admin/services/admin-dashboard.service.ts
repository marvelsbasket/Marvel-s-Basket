import { apiClient } from '@/lib/api';
import { ENDPOINTS } from '@/lib/api/endpoints';

export type AdminDateRange =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'prev_month'
  | 'custom';

export interface AdminDateRangeParams {
  range?: AdminDateRange;
  from?: string;
  to?: string;
}

export interface AdminDashboardOverview {
  dateRange: {
    range: AdminDateRange;
    from: string;
    to: string;
    fromIstDate: string;
    toIstDate: string;
    timezone: string;
  };
  metrics: {
    totalCustomers: number;
    activeCustomers: number;
    totalSellers: number;
    activeSellers: number;
    pendingSellers: number;
    suspendedSellers: number;
    totalMasterProducts: number;
    draftProducts: number;
    activeListings: number;
    ordersToday: number;
    activeOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    successfulPaymentsCount: number;
    failedPaymentsCount: number;
    pendingRefundsCount: number;
    reportedReviewsCount: number;
    periodGrossOrderValue: number;
    periodCollectedPayments: number;
    periodRefundsTotal: number;
  };
  salesTrend: Array<{
    date: string;
    orders: number;
    grossSales: number;
  }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    storeNameSnapshot: string | null;
    createdAt: string;
  }>;
  recentPaymentFailures: Array<{
    id: string;
    orderId: string;
    orderNumber: string;
    amount: number;
    provider: string;
    failureReason: string | null;
    createdAt: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    actor: { name: string | null; email: string } | null;
  }>;
}

export interface AdminMarketplaceReports {
  dateRange: {
    range: AdminDateRange;
    from: string;
    to: string;
    fromIstDate: string;
    toIstDate: string;
    timezone: string;
  };
  summary: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    grossOrderValue: number;
    successfulCollections: number;
    refundsTotal: number;
    netCollectedAmount: number;
    platformFundedDiscounts: number;
    sellerFundedDiscounts: number;
    commissionRevenue: number;
    sellerEarnings: number;
    pendingSettlements: number;
    completedSettlements: number;
    newCustomersCount: number;
    newSellersCount: number;
  };
  dailySeries: Array<{
    date: string;
    orders: number;
    grossOrderValue: number;
  }>;
  topSellers: Array<{
    sellerId: string;
    storeName: string;
    orders: number;
    grossSales: number;
  }>;
  topCategories: Array<{
    categoryName: string;
    unitsSold: number;
    revenue: number;
  }>;
}

export interface AdminCustomerListItem {
  id: string;
  name: string | null;
  email: string;
  phoneMasked: string | null;
  status: string;
  totalOrders: number;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AdminCustomerDetail {
  id: string;
  name: string | null;
  email: string;
  phoneMasked: string | null;
  status: string;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  roles: string[];
  counts: {
    addresses: number;
    orders: number;
    reviews: number;
    refunds: number;
    refundedAmount: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    storeNameSnapshot: string | null;
    createdAt: string;
  }>;
  recentReviews: Array<{
    id: string;
    rating: number;
    status: string;
    comment: string | null;
    createdAt: string;
    product: { name: string } | null;
  }>;
  auditHistory: Array<{
    id: string;
    action: string;
    newValues: unknown;
    createdAt: string;
    actor: { name: string | null } | null;
  }>;
}

export interface AdminAuditLogItem {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldValues: unknown;
  newValues: unknown;
  createdAt: string;
  actor: { id: string; name: string | null; email: string } | null;
}

export interface AdminPlatformSetting {
  id: string;
  key: string;
  value: unknown;
  description: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

function buildRangeQuery(params?: AdminDateRangeParams): string {
  if (!params) return '';
  const qs = new URLSearchParams();
  if (params.range) qs.set('range', params.range);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export class AdminDashboardService {
  static async getOverview(params?: AdminDateRangeParams): Promise<AdminDashboardOverview> {
    const res = await apiClient.get<AdminDashboardOverview>(
      `${ENDPOINTS.ADMIN_DASHBOARD.OVERVIEW}${buildRangeQuery(params)}`,
    );
    return res.data!;
  }

  static async getMarketplaceReports(
    params?: AdminDateRangeParams,
  ): Promise<AdminMarketplaceReports> {
    const res = await apiClient.get<AdminMarketplaceReports>(
      `${ENDPOINTS.ADMIN_DASHBOARD.REPORTS_MARKETPLACE}${buildRangeQuery(params)}`,
    );
    return res.data!;
  }

  static getOrdersExportUrl(params?: AdminDateRangeParams): string {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
    return `${baseUrl}${ENDPOINTS.ADMIN_DASHBOARD.REPORTS_EXPORT}${buildRangeQuery(params)}`;
  }

  static async listCustomers(params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }): Promise<{
    items: AdminCustomerListItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{
      items: AdminCustomerListItem[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(`${ENDPOINTS.ADMIN_DASHBOARD.CUSTOMERS}${suffix}`);
    return res.data!;
  }

  static async getCustomerDetail(id: string): Promise<AdminCustomerDetail> {
    const res = await apiClient.get<AdminCustomerDetail>(
      ENDPOINTS.ADMIN_DASHBOARD.CUSTOMER_DETAIL(id),
    );
    return res.data!;
  }

  static async suspendCustomer(id: string, reason: string): Promise<{ status: string }> {
    const res = await apiClient.post<{ status: string }>(
      ENDPOINTS.ADMIN_DASHBOARD.CUSTOMER_SUSPEND(id),
      { reason },
    );
    return res.data!;
  }

  static async reactivateCustomer(id: string, reason: string): Promise<{ status: string }> {
    const res = await apiClient.post<{ status: string }>(
      ENDPOINTS.ADMIN_DASHBOARD.CUSTOMER_REACTIVATE(id),
      { reason },
    );
    return res.data!;
  }

  static async listAuditLogs(params?: {
    page?: number;
    limit?: number;
    search?: string;
    action?: string;
    entityType?: string;
  }): Promise<{
    items: AdminAuditLogItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.search) qs.set('search', params.search);
    if (params?.action) qs.set('action', params.action);
    if (params?.entityType) qs.set('entityType', params.entityType);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiClient.get<{
      items: AdminAuditLogItem[];
      meta: { page: number; limit: number; total: number; totalPages: number };
    }>(`${ENDPOINTS.ADMIN_DASHBOARD.AUDIT_LOGS}${suffix}`);
    return res.data!;
  }

  static async listPlatformSettings(): Promise<AdminPlatformSetting[]> {
    const res = await apiClient.get<AdminPlatformSetting[]>(ENDPOINTS.ADMIN_DASHBOARD.SETTINGS);
    return res.data || [];
  }

  static async updatePlatformSetting(
    key: string,
    payload: { value: unknown; description?: string; reason: string },
  ): Promise<AdminPlatformSetting> {
    const res = await apiClient.patch<AdminPlatformSetting>(
      ENDPOINTS.ADMIN_DASHBOARD.SETTING_UPDATE(key),
      payload,
    );
    return res.data!;
  }

  static async retryRefund(refundId: string): Promise<unknown> {
    const res = await apiClient.post(ENDPOINTS.ADMIN_DASHBOARD.RETRY_REFUND(refundId), {});
    return res.data;
  }
}
