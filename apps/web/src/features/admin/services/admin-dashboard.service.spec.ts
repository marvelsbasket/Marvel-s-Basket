import { apiClient } from '@/lib/api';
import { ENDPOINTS } from '@/lib/api/endpoints';
import { AdminDashboardService } from './admin-dashboard.service';

jest.mock('@/lib/api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

describe('AdminDashboardService (Web)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches admin overview and marketplace reports', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { metrics: { totalCustomers: 10 } } });
    const overview = await AdminDashboardService.getOverview({ range: '30d' });
    expect(apiClient.get).toHaveBeenCalledWith(`${ENDPOINTS.ADMIN_DASHBOARD.OVERVIEW}?range=30d`);
    expect(overview.metrics.totalCustomers).toBe(10);

    (apiClient.get as jest.Mock).mockResolvedValue({ data: { summary: { grossOrderValue: 5000 } } });
    const reports = await AdminDashboardService.getMarketplaceReports({ range: '7d' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.ADMIN_DASHBOARD.REPORTS_MARKETPLACE}?range=7d`,
    );
    expect(reports.summary.grossOrderValue).toBe(5000);
  });

  it('manages customers and retries failed refunds', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { items: [], meta: { totalPages: 1 } } });
    await AdminDashboardService.listCustomers({ page: 1, status: 'ACTIVE' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.ADMIN_DASHBOARD.CUSTOMERS}?page=1&status=ACTIVE`,
    );

    (apiClient.post as jest.Mock).mockResolvedValue({ data: { status: 'SUSPENDED' } });
    const res = await AdminDashboardService.suspendCustomer('cust-1', 'Fraud activity');
    expect(apiClient.post).toHaveBeenCalledWith(
      ENDPOINTS.ADMIN_DASHBOARD.CUSTOMER_SUSPEND('cust-1'),
      { reason: 'Fraud activity' },
    );
    expect(res.status).toBe('SUSPENDED');

    await AdminDashboardService.retryRefund('ref-1');
    expect(apiClient.post).toHaveBeenCalledWith(
      ENDPOINTS.ADMIN_DASHBOARD.RETRY_REFUND('ref-1'),
      {},
    );
  });

  it('fetches audit logs and updates platform settings', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { items: [], meta: { totalPages: 1 } } });
    await AdminDashboardService.listAuditLogs({ page: 1, entityType: 'User' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.ADMIN_DASHBOARD.AUDIT_LOGS}?page=1&entityType=User`,
    );

    (apiClient.patch as jest.Mock).mockResolvedValue({ data: { key: 'mov', value: 199 } });
    const updated = await AdminDashboardService.updatePlatformSetting('mov', {
      value: 199,
      reason: 'Approved update',
    });
    expect(apiClient.patch).toHaveBeenCalledWith(
      ENDPOINTS.ADMIN_DASHBOARD.SETTING_UPDATE('mov'),
      { value: 199, reason: 'Approved update' },
    );
    expect(updated.value).toBe(199);
  });
});
