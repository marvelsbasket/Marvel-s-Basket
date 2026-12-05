'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  MessageSquareWarning,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import {
  AdminDashboardOverview,
  AdminDashboardService,
  AdminDateRange,
} from '@/features/admin/services/admin-dashboard.service';
import { SalesTrendChart } from '@/features/seller/components/sales-trend-chart';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui';
import { ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const RANGE_OPTIONS: Array<{ value: AdminDateRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'prev_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom' },
];

export default function AdminDashboardPage() {
  const [range, setRange] = useState<AdminDateRange>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<AdminDashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (range === 'custom' && (!customFrom || !customTo)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await AdminDashboardService.getOverview({
        range,
        from: range === 'custom' ? new Date(customFrom).toISOString() : undefined,
        to: range === 'custom' ? new Date(`${customTo}T23:59:59`).toISOString() : undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load marketplace overview');
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState title="Could not load admin overview" message={error} onRetry={loadOverview} />;
  }

  if (!data) return null;

  const { metrics } = data;

  const kpis = [
    {
      label: 'Customers (Active / Total)',
      value: `${metrics.activeCustomers} / ${metrics.totalCustomers}`,
      icon: Users,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Sellers (Active / Pending)',
      value: `${metrics.activeSellers} / ${metrics.pendingSellers}`,
      icon: Store,
      tone: 'bg-emerald-50 text-brand',
    },
    {
      label: 'Master Catalog / Active Listings',
      value: `${metrics.totalMasterProducts} / ${metrics.activeListings}`,
      icon: Package,
      tone: 'bg-purple-50 text-purple-600',
    },
    {
      label: 'Orders (Today / Active)',
      value: `${metrics.ordersToday} / ${metrics.activeOrders}`,
      icon: ShoppingBag,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Period Gross Order Value',
      value: formatINR(metrics.periodGrossOrderValue),
      icon: IndianRupee,
      tone: 'bg-emerald-50 text-forest',
    },
    {
      label: 'Collected Payments',
      value: formatINR(metrics.periodCollectedPayments),
      icon: CreditCard,
      tone: 'bg-emerald-50 text-brand',
    },
    {
      label: 'Processed Refunds',
      value: formatINR(metrics.periodRefundsTotal),
      icon: RotateCcw,
      tone: 'bg-red-50 text-red-600',
    },
    {
      label: 'Completed / Cancelled Orders',
      value: `${metrics.completedOrders} / ${metrics.cancelledOrders}`,
      icon: CheckCircle2,
      tone: 'bg-surface text-ink-secondary',
    },
  ];

  const chartData = data.salesTrend.map((pt) => ({
    date: pt.date,
    orders: pt.orders,
    netSales: pt.grossSales,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Marketplace Overview</h1>
          <p className="text-sm text-ink-muted">
            Platform operations & metrics ({data.dateRange.fromIstDate} to {data.dateRange.toIstDate}{' '}
            IST)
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
          <Button variant="outline" size="sm" onClick={loadOverview} disabled={loading}>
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
            <Button variant="brand" size="sm" onClick={loadOverview}>
              Apply
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${kpi.tone}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-ink-muted">{kpi.label}</p>
                  <p className="truncate text-lg font-extrabold text-ink">{kpi.value}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Action Queues */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <Link href="/admin/sellers" className="block">
          <Card className="border-amber-200 bg-amber-50/50 transition-colors hover:bg-amber-50">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-semibold text-amber-800">Pending KYC Approvals</p>
                <p className="text-xl font-extrabold text-ink">{metrics.pendingSellers}</p>
              </div>
              <Store className="h-5 w-5 text-amber-600" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/refunds" className="block">
          <Card className="border-blue-200 bg-blue-50/50 transition-colors hover:bg-blue-50">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-semibold text-blue-800">Pending Refunds</p>
                <p className="text-xl font-extrabold text-ink">{metrics.pendingRefundsCount}</p>
              </div>
              <RotateCcw className="h-5 w-5 text-blue-600" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/reviews" className="block">
          <Card className="border-purple-200 bg-purple-50/50 transition-colors hover:bg-purple-50">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-semibold text-purple-800">Reported Reviews</p>
                <p className="text-xl font-extrabold text-ink">{metrics.reportedReviewsCount}</p>
              </div>
              <MessageSquareWarning className="h-5 w-5 text-purple-600" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/admin/payments" className="block">
          <Card className="border-red-200 bg-red-50/50 transition-colors hover:bg-red-50">
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs font-semibold text-red-800">Failed Payments (Period)</p>
                <p className="text-xl font-extrabold text-ink">{metrics.failedPaymentsCount}</p>
              </div>
              <AlertCircle className="h-5 w-5 text-red-600" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* Sales Trend */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-base font-bold">Marketplace Gross Sales Trend</CardTitle>
          <Link
            href="/admin/reports"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            Full Reports <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          <SalesTrendChart data={chartData} />
        </CardContent>
      </Card>

      {/* Recent Orders, Payment Failures, Audit Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Recent Orders</CardTitle>
            <Link href="/admin/orders" className="text-xs font-semibold text-brand hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border text-xs">
              {data.recentOrders.map((o) => (
                <div key={o.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-bold text-ink">{o.orderNumber}</p>
                    <p className="text-ink-muted">{o.storeNameSnapshot || 'Store'}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-ink">{formatINR(o.totalAmount)}</p>
                    <Badge variant="neutral" className="mt-0.5 text-[10px]">
                      {o.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Recent Payment Failures</CardTitle>
            <Link href="/admin/payments" className="text-xs font-semibold text-brand hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentPaymentFailures.length === 0 ? (
              <p className="py-4 text-xs text-ink-muted">No recent payment failures.</p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {data.recentPaymentFailures.map((p) => (
                  <div key={p.id} className="py-2.5">
                    <div className="flex justify-between font-bold text-ink">
                      <span>{p.orderNumber}</span>
                      <span className="text-red-600">{formatINR(p.amount)}</span>
                    </div>
                    <p className="mt-0.5 truncate text-ink-muted">
                      {p.failureReason || p.provider}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Recent Admin Activity</CardTitle>
            <Link href="/admin/audit-logs" className="text-xs font-semibold text-brand hover:underline">
              Audit Logs
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentAuditLogs.length === 0 ? (
              <p className="py-4 text-xs text-ink-muted">No recent audit events.</p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {data.recentAuditLogs.map((a) => (
                  <div key={a.id} className="py-2.5">
                    <p className="font-bold text-ink">{a.action}</p>
                    <p className="text-ink-muted">
                      {a.entityType} · {a.actor?.name || a.actor?.email || 'System'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
