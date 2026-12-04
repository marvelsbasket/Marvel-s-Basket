'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  DashboardDateRange,
  SellerDashboardService,
  SellerSalesAnalytics,
} from '@/features/seller/services/seller-dashboard.service';
import { SalesTrendChart } from '@/features/seller/components/sales-trend-chart';
import { Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const RANGE_OPTIONS: Array<{ value: DashboardDateRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'prev_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom' },
];

export default function SellerAnalyticsPage() {
  const [range, setRange] = useState<DashboardDateRange>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<SellerSalesAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    if (range === 'custom' && (!customFrom || !customTo)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await SellerDashboardService.getSalesAnalytics({
        range,
        from: range === 'custom' ? new Date(customFrom).toISOString() : undefined,
        to: range === 'custom' ? new Date(`${customTo}T23:59:59`).toISOString() : undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sales analytics');
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('mb_access_token') : null;
    const url = SellerDashboardService.getOrdersExportUrl({
      range,
      from: range === 'custom' && customFrom ? new Date(customFrom).toISOString() : undefined,
      to:
        range === 'custom' && customTo
          ? new Date(`${customTo}T23:59:59`).toISOString()
          : undefined,
    });

    const resp = await fetch(url, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) return;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = `seller-orders-${range}.csv`;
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
    return <ErrorState title="Could not load analytics" message={error} onRetry={loadAnalytics} />;
  }

  if (!data) return null;

  const { summary } = data;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Sales Analytics & Reports</h1>
          <p className="text-sm text-ink-muted">
            Authoritative order & revenue metrics ({data.dateRange.fromIstDate} to{' '}
            {data.dateRange.toIstDate} IST)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-white p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRange(opt.value)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  range === opt.value
                    ? 'bg-forest text-white'
                    : 'text-ink-secondary hover:bg-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="mr-1.5 h-4 w-4" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={loadAnalytics} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {range === 'custom' && (
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">From</label>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">To</label>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
            <Button variant="brand" size="sm" onClick={loadAnalytics}>
              Apply
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Financial & Order Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Gross Order Value</p>
            <p className="mt-1 text-lg font-extrabold text-ink">
              {formatINR(summary.grossOrderValue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Net Recognized Sales</p>
            <p className="mt-1 text-lg font-extrabold text-brand">{formatINR(summary.netSales)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Average Order Value</p>
            <p className="mt-1 text-lg font-extrabold text-ink">
              {formatINR(summary.averageOrderValue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Completed / Cancelled</p>
            <p className="mt-1 text-lg font-extrabold text-ink">
              {summary.completedOrders} / {summary.cancelledOrders}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Units Sold</p>
            <p className="mt-1 text-lg font-extrabold text-ink">{summary.unitsSold}</p>
          </CardContent>
        </Card>
      </div>

      {/* Discount & Deduction Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Seller-Funded Discounts</p>
            <p className="mt-1 text-base font-bold text-ink">
              {formatINR(summary.sellerFundedDiscounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Platform-Funded Coupons</p>
            <p className="mt-1 text-base font-bold text-ink">
              {formatINR(summary.platformFundedDiscounts)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Refunded Value</p>
            <p className="mt-1 text-base font-bold text-red-600">
              {formatINR(summary.refundedValue)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-ink-muted">Est. Net Seller Earnings</p>
            <p className="mt-1 text-base font-bold text-forest">
              {formatINR(summary.netSellerEarnings)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Sales by Date */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold">Daily Sales Trend</CardTitle>
        </CardHeader>
        <CardContent>
          <SalesTrendChart data={data.salesByDate} />
        </CardContent>
      </Card>

      {/* Product Performance & Category Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Best-Selling Products</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topProducts.length === 0 ? (
              <EmptyState title="No product sales" description="No recognized sales in this period." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-ink-muted">
                      <th className="py-2 pr-4">Product</th>
                      <th className="py-2 pr-4 text-right">Units</th>
                      <th className="py-2 pr-4 text-right">MRP Value</th>
                      <th className="py-2 text-right">Net Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.topProducts.map((p) => (
                      <tr key={p.productId}>
                        <td className="py-2.5 pr-4">
                          <p className="font-semibold text-ink">{p.name}</p>
                          {p.variantName && (
                            <p className="text-xs text-ink-muted">{p.variantName}</p>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-medium">{p.unitsSold}</td>
                        <td className="py-2.5 pr-4 text-right text-ink-muted">
                          {formatINR(p.grossRevenue)}
                        </td>
                        <td className="py-2.5 text-right font-bold text-ink">
                          {formatINR(p.netRevenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Sales by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {data.salesByCategory.length === 0 ? (
              <EmptyState title="No category data" description="No sales recorded." />
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.salesByCategory.map((c) => (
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
