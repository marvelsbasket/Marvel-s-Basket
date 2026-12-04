import { apiClient } from '@/lib/api';
import { ENDPOINTS } from '@/lib/api/endpoints';
import { SellerDashboardService } from './seller-dashboard.service';
import { SellerService } from './seller.service';

jest.mock('@/lib/api', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

describe('SellerDashboardService (Web)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches dashboard overview with range query parameter', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { store: { id: 's1' } } });
    const res = await SellerDashboardService.getOverview({ range: '30d' });
    expect(apiClient.get).toHaveBeenCalledWith(`${ENDPOINTS.SELLER_DASHBOARD.OVERVIEW}?range=30d`);
    expect(res.store.id).toBe('s1');
  });

  it('fetches sales analytics and earnings summary', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { summary: { netSales: 1000 } } });
    const analytics = await SellerDashboardService.getSalesAnalytics({ range: '7d' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.SELLER_DASHBOARD.ANALYTICS_SALES}?range=7d`,
    );
    expect(analytics.summary.netSales).toBe(1000);

    (apiClient.get as jest.Mock).mockResolvedValue({ data: { netSellerEarnings: 850 } });
    const earnings = await SellerDashboardService.getEarningsSummary({ range: 'this_month' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.SELLER_DASHBOARD.EARNINGS_SUMMARY}?range=this_month`,
    );
    expect(earnings.netSellerEarnings).toBe(850);
  });

  it('fetches paginated ledger transactions and settlements', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({ data: { items: [], meta: { page: 1 } } });
    await SellerDashboardService.getLedgerTransactions({
      page: 2,
      limit: 15,
      entryType: 'ORDER_CREDIT',
    });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.SELLER_DASHBOARD.EARNINGS_TRANSACTIONS}?page=2&limit=15&entryType=ORDER_CREDIT`,
    );

    await SellerDashboardService.getSettlements({ page: 1, status: 'COMPLETED' });
    expect(apiClient.get).toHaveBeenCalledWith(
      `${ENDPOINTS.SELLER_DASHBOARD.SETTLEMENTS}?page=1&status=COMPLETED`,
    );
  });

  it('fetches bank details and submits bank update request via SellerService', async () => {
    (apiClient.get as jest.Mock).mockResolvedValue({
      data: { bankAccountNumberMasked: '••••1234' },
    });
    const bank = await SellerService.getBankDetails();
    expect(apiClient.get).toHaveBeenCalledWith(ENDPOINTS.SELLERS.BANK);
    expect(bank.bankAccountNumberMasked).toBe('••••1234');

    (apiClient.post as jest.Mock).mockResolvedValue({ data: { submitted: true } });
    const reqRes = await SellerService.requestBankUpdate({
      bankAccountHolderName: 'Test',
      bankAccountNumber: '1234567890',
      bankIfscCode: 'HDFC0001234',
      bankName: 'HDFC',
      bankAccountType: 'CURRENT',
    });
    expect(apiClient.post).toHaveBeenCalledWith(
      ENDPOINTS.SELLERS.BANK_UPDATE_REQUEST,
      expect.any(Object),
    );
    expect(reqRes.submitted).toBe(true);
  });
});
