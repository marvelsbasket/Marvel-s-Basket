'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  AdminDashboardService,
  AdminDateRange,
  AdminMarketplaceReports,
} from '@/features/admin/services/admin-dashboard.service';
import { SalesTrendChart } from '@/features/seller/components/sales-trend-chart';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

export default function AdminReportsPage() {
  const [range, setRange] = useState<AdminDateRange>('30d');
  const [data, setData] = useState<AdminMarketplaceReports | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await AdminDashboardService.getMarketplaceReports({ range });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load marketplace reports');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportCsv = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mb_access_token') : null;
    const url = AdminDashboardService.getOrdersExportUrl({ range });
    const resp = await fetch(url, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `marketplace-orders-${range}.csv`;
    a.click();
    URL.revokeObjectURL(objUrl);
  };

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState title="Could not load reports" message={error} onRetry={loadReports} />;
  }

  if (!data) return null;

  const { summary } = data;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Marketplace Reports & Analytics</h1>
          <p className="text-sm text-ink-muted">
            Reconciled order, payment, refund, commission, and settlement metrics (
            {data.dateRange.fromIstDate} to {data.dateRange.toIstDate} IST)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as AdminDateRange)}
            className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="prev_month">Previous Month</option>
          </select>
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" /> Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={loadReports} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Authoritative Financial Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Gross Order Value</p>
            <p className="mt-1 text-lg font-extrabold text-ink">
              {formatINR(summary.grossOrderValue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Successful Collections</p>
            <p className="mt-1 text-lg font-extrabold text-brand">
              {formatINR(summary.successfulCollections)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Refunds Processed</p>
            <p className="mt-1 text-lg font-extrabold text-red-600">
              -{formatINR(summary.refundsTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Net Collected Amount</p>
            <p className="mt-1 text-lg font-extrabold text-forest">
              {formatINR(summary.netCollectedAmount)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Platform-Funded Coupons</p>
            <p className="mt-1 text-base font-bold text-ink">
              {formatINR(summary.platformFundedDiscounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Seller-Funded Discounts</p>
            <p className="mt-1 text-base font-bold text-ink">
              {formatINR(summary.sellerFundedDiscounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Commission Revenue</p>
            <p className="mt-1 text-base font-bold text-forest">
              {formatINR(summary.commissionRevenue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Pending / Completed Settlements</p>
            <p className="mt-1 text-sm font-bold text-ink">
              {formatINR(summary.pendingSettlements)} / {formatINR(summary.completedSettlements)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold">Daily Gross Order Value</CardTitle>
        </CardHeader>
        <CardContent>
          <SalesTrendChart
            data={data.dailySeries.map((d) => ({
              date: d.date,
              orders: d.orders,
              netSales: d.grossOrderValue,
            }))}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Top Performing Stores</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topSellers.length === 0 ? (
              <EmptyState title="No store sales" description="No orders in selected period." />
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.topSellers.map((s) => (
                  <li key={s.sellerId} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-ink">{s.storeName}</p>
                      <p className="text-xs text-ink-muted">{s.orders} orders</p>
                    </div>
                    <span className="font-bold text-ink">{formatINR(s.grossSales)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Top Categories</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topCategories.length === 0 ? (
              <EmptyState title="No category data" description="No items sold in selected period." />
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.topCategories.map((c) => (
                  <li key={c.categoryName} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-ink">{c.categoryName}</p>
                      <p className="text-xs text-ink-muted">{c.unitsSold} units</p>
                    </div>
                    <span className="font-bold text-ink">{formatINR(c.revenue)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
