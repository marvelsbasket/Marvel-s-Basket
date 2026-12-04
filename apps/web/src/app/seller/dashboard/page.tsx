'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
  Clock,
  IndianRupee,
  Landmark,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  DashboardDateRange,
  SellerDashboardOverview,
  SellerDashboardService,
} from '@/features/seller/services/seller-dashboard.service';
import { SalesTrendChart } from '@/features/seller/components/sales-trend-chart';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const RANGE_OPTIONS: Array<{ value: DashboardDateRange; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'prev_month', label: 'Previous Month' },
  { value: 'custom', label: 'Custom' },
];

export default function SellerDashboardPage() {
  const [range, setRange] = useState<DashboardDateRange>('7d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<SellerDashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (range === 'custom' && (!customFrom || !customTo)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await SellerDashboardService.getOverview({
        range,
        from: range === 'custom' ? new Date(customFrom).toISOString() : undefined,
        to: range === 'custom' ? new Date(`${customTo}T23:59:59`).toISOString() : undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load seller overview');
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
    return <ErrorState title="Could not load dashboard" message={error} onRetry={loadOverview} />;
  }

  if (!data) return null;

  const { metrics } = data;

  const kpiCards = [
    {
      label: "Today's Orders",
      value: String(metrics.todayOrders),
      icon: ShoppingBag,
      tone: 'bg-emerald-50 text-brand',
    },
    {
      label: 'Pending Orders',
      value: String(metrics.pendingOrders),
      icon: Clock,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Action Required',
      value: String(metrics.actionRequiredOrders),
      icon: AlertTriangle,
      tone: 'bg-orange-50 text-orange-600',
    },
    {
      label: "Today's Sales",
      value: formatINR(metrics.todaySales),
      icon: IndianRupee,
      tone: 'bg-emerald-50 text-forest',
    },
    {
      label: 'Period Net Sales',
      value: formatINR(metrics.periodNetSales),
      icon: TrendingUp,
      tone: 'bg-emerald-50 text-brand',
    },
    {
      label: 'Active / Total Listings',
      value: `${metrics.activeListings} / ${metrics.totalListings}`,
      icon: Package,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Low / Out of Stock',
      value: `${metrics.lowStockCount} / ${metrics.outOfStockCount}`,
      icon: Boxes,
      tone:
        metrics.lowStockCount + metrics.outOfStockCount > 0
          ? 'bg-red-50 text-red-600'
          : 'bg-surface text-ink-muted',
    },
    {
      label: 'Pending Settlement',
      value: formatINR(metrics.pendingSettlementAmount),
      icon: Landmark,
      tone: 'bg-purple-50 text-purple-600',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Header & Date Filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Welcome back, {data.store.name}</h1>
          <p className="text-sm text-ink-muted">
            Store operations overview ({data.dateRange.fromIstDate} to {data.dateRange.toIstDate} IST)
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

          <Button
            variant="outline"
            size="sm"
            onClick={loadOverview}
            disabled={loading}
            aria-label="Refresh overview"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {range === 'custom' && (
        <Card>
          <CardContent className="flex flex-wrap items-end gap-3 p-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">From Date</label>
              <Input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">To Date</label>
              <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
            <Button variant="brand" size="sm" onClick={loadOverview}>
              Apply Range
            </Button>
          </CardContent>
        </Card>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpiCards.map((kpi) => {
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

      {/* Pending Actions Banner */}
      {(metrics.actionRequiredOrders > 0 ||
        metrics.lowStockCount > 0 ||
        metrics.outOfStockCount > 0) && (
        <Card className="border-amber-200 bg-amber-50/60">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <div className="text-sm">
                <span className="font-bold text-ink">Pending Actions: </span>
                <span className="text-ink-secondary">
                  {metrics.actionRequiredOrders} orders awaiting fulfillment,{' '}
                  {metrics.lowStockCount} low-stock and {metrics.outOfStockCount} out-of-stock
                  listings.
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              {metrics.actionRequiredOrders > 0 && (
                <Link href="/seller/orders">
                  <Button variant="brand" size="sm">
                    Process Orders
                  </Button>
                </Link>
              )}
              {metrics.lowStockCount + metrics.outOfStockCount > 0 && (
                <Link href="/seller/inventory">
                  <Button variant="outline" size="sm">
                    Review Stock
                  </Button>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sales Trend & Top Selling Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Sales Trend (Net Sales)</CardTitle>
            <Link
              href="/seller/analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Full Analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            <SalesTrendChart data={data.salesTrend} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Top-Selling Products</CardTitle>
          </CardHeader>
          <CardContent>
            {data.topProducts.length === 0 ? (
              <EmptyState
                title="No sales yet"
                description="Top products will appear once orders are placed."
              />
            ) : (
              <ul className="divide-y divide-border">
                {data.topProducts.map((p) => (
                  <li key={p.productId} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-3">
                      <p className="truncate font-semibold text-ink">{p.name}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {p.variantName || 'Standard'} · {p.unitsSold} sold
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-ink">{formatINR(p.revenue)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders & Low-Stock Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Recent Orders</CardTitle>
            <Link
              href="/seller/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentOrders.length === 0 ? (
              <EmptyState title="No orders yet" description="New customer orders will appear here." />
            ) : (
              <div className="divide-y divide-border">
                {data.recentOrders.map((o) => (
                  <Link
                    key={o.id}
                    href={`/seller/orders/${o.id}`}
                    className="flex items-center justify-between py-3 transition-colors hover:bg-surface-subtle"
                  >
                    <div>
                      <p className="text-sm font-bold text-ink">{o.orderNumber}</p>
                      <p className="text-xs text-ink-muted">
                        {o.itemsCount} items · {o.paymentMethod}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-ink">{formatINR(o.totalAmount)}</p>
                      <Badge variant="neutral" className="mt-0.5 text-[10px]">
                        {o.status}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Low-Stock Alerts</CardTitle>
            <Link
              href="/seller/inventory"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Manage Inventory <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {data.lowStockAlerts.length === 0 ? (
              <div className="flex items-center gap-2 py-6 text-sm text-brand">
                <CheckCircle2 className="h-5 w-5" />
                All active listings are well stocked.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.lowStockAlerts.map((item) => (
                  <div key={item.listingId} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-3">
                      <p className="truncate font-semibold text-ink">{item.productName}</p>
                      <p className="truncate text-xs text-ink-muted">
                        {item.variantName || item.sku || 'Default'} · Threshold {item.lowStockThreshold}
                      </p>
                    </div>
                    <Badge
                      variant={item.availableQuantity <= 0 ? 'neutral' : 'cta'}
                      className={
                        item.availableQuantity <= 0
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800'
                      }
                    >
                      {item.availableQuantity} left
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Inventory Changes, Settlements, Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">Recent Stock Movements</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recentInventoryChanges.length === 0 ? (
              <p className="py-4 text-sm text-ink-muted">No recent inventory movements.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {data.recentInventoryChanges.map((ch) => (
                  <li key={ch.id} className="py-2.5">
                    <div className="flex justify-between font-semibold text-ink">
                      <span className="truncate pr-2">{ch.productName}</span>
                      <span>
                        {ch.stockBefore} → {ch.stockAfter}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink-muted">{ch.type}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">Recent Settlements</CardTitle>
            <Link href="/seller/settlements" className="text-xs font-semibold text-brand hover:underline">
              History
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentSettlements.length === 0 ? (
              <p className="py-4 text-sm text-ink-muted">No settlements generated yet.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {data.recentSettlements.map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold text-ink">{s.settlementNumber}</p>
                      <p className="text-ink-muted">{s.status}</p>
                    </div>
                    <span className="font-bold text-ink">{formatINR(s.netAmount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-1.5 text-base font-bold">
              <Bell className="h-4 w-4 text-brand" /> Notifications
            </CardTitle>
            <Link href="/seller/notifications" className="text-xs font-semibold text-brand hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent>
            {data.recentNotifications.length === 0 ? (
              <p className="py-4 text-sm text-ink-muted">No unread notifications.</p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {data.recentNotifications.map((n) => (
                  <li key={n.id} className="py-2.5">
                    <p className="font-semibold text-ink">{n.title}</p>
                    <p className="line-clamp-2 text-ink-muted">{n.message}</p>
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
