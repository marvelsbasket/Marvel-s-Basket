'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Info, RefreshCw } from 'lucide-react';
import {
  DashboardDateRange,
  SellerDashboardService,
  SellerEarningsSummary,
  SellerLedgerTransaction,
} from '@/features/seller/services/seller-dashboard.service';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const ENTRY_TYPES = [
  '',
  'ORDER_CREDIT',
  'COMMISSION_DEBIT',
  'REFUND_DEBIT',
  'SETTLEMENT_PAYOUT',
  'ADJUSTMENT',
];

export default function SellerEarningsPage() {
  const [range, setRange] = useState<DashboardDateRange>('30d');
  const [summary, setSummary] = useState<SellerEarningsSummary | null>(null);
  const [transactions, setTransactions] = useState<SellerLedgerTransaction[]>([]);
  const [entryType, setEntryType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, txRes] = await Promise.all([
        SellerDashboardService.getEarningsSummary({ range }),
        SellerDashboardService.getLedgerTransactions({
          page,
          limit: 15,
          entryType: entryType || undefined,
        }),
      ]);
      setSummary(sumRes);
      setTransactions(txRes.items);
      setTotalPages(Math.max(1, txRes.meta.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load earnings');
    } finally {
      setLoading(false);
    }
  }, [range, page, entryType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading && !summary) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !summary) {
    return <ErrorState title="Could not load earnings" message={error} onRetry={loadData} />;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Earnings & Ledger</h1>
          <p className="text-sm text-ink-muted">
            Authoritative breakdown of delivered sales, commissions, refunds, and payouts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as DashboardDateRange)}
            className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold text-ink"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="this_month">This Month</option>
            <option value="prev_month">Previous Month</option>
          </select>
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Link href="/seller/settlements">
            <Button variant="brand" size="sm">
              Settlement History
            </Button>
          </Link>
        </div>
      </div>

      {summary && !summary.hasFinalizedCommission && summary.grossSales > 0 && (
        <Card className="border-blue-200 bg-blue-50/70">
          <CardContent className="flex items-center gap-3 p-4 text-xs text-blue-900">
            <Info className="h-4 w-4 shrink-0 text-blue-600" />
            <span>
              Commission records for delivered orders in this period are finalized during the
              settlement batch run. Displayed net earnings reflect currently posted ledger entries
              and delivered order snapshots.
            </span>
          </CardContent>
        </Card>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Gross Delivered Sales</p>
              <p className="mt-1 text-lg font-extrabold text-ink">
                {formatINR(summary.grossSales)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Commission + Tax</p>
              <p className="mt-1 text-lg font-extrabold text-red-600">
                -{formatINR(summary.commissionDeductions + summary.taxOnCommission)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Refund Adjustments</p>
              <p className="mt-1 text-lg font-extrabold text-red-600">
                -{formatINR(summary.refundAdjustments)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Net Seller Earnings</p>
              <p className="mt-1 text-lg font-extrabold text-forest">
                {formatINR(summary.netSellerEarnings)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-ink-muted">Pending / Settled</p>
              <p className="mt-1 text-sm font-bold text-ink">
                {formatINR(summary.pendingSettlement)} / {formatINR(summary.settledAmount)}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Ledger Transactions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base font-bold">Financial Ledger Transactions</CardTitle>
          <select
            value={entryType}
            onChange={(e) => {
              setEntryType(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-white px-3 py-1.5 text-xs font-semibold text-ink"
          >
            <option value="">All Entry Types</option>
            {ENTRY_TYPES.filter(Boolean).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent>
          {transactions.length === 0 ? (
            <EmptyState
              title="No ledger transactions"
              description="Immutable ledger entries will appear here as orders are settled."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-ink-muted">
                      <th className="py-2 pr-4">Date</th>
                      <th className="py-2 pr-4">Type</th>
                      <th className="py-2 pr-4">Description</th>
                      <th className="py-2 pr-4 text-right">Amount</th>
                      <th className="py-2 text-right">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="whitespace-nowrap py-2.5 pr-4 text-xs text-ink-muted">
                          {new Date(tx.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="neutral" className="text-[10px]">
                            {tx.entryType}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-ink">
                          {tx.description}
                          {tx.orderNumber && (
                            <span className="ml-1.5 font-semibold text-brand">
                              ({tx.orderNumber})
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-2.5 pr-4 text-right font-bold ${
                            tx.amount >= 0 ? 'text-brand' : 'text-red-600'
                          }`}
                        >
                          {tx.amount >= 0 ? '+' : ''}
                          {formatINR(tx.amount)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-ink">
                          {formatINR(tx.balanceAfter)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-ink-muted">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
