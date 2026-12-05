'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { PaymentsService } from '@/features/payments/services/payments.service';
import { AdminDashboardService } from '@/features/admin/services/admin-dashboard.service';
import { RefundStatusType, RefundSummaryItem } from '@marvels-basket/shared';
import { Badge, Button, Card, CardContent } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const REFUND_STATUSES = ['', 'PENDING', 'PROCESSING', 'PROCESSED', 'COMPLETED', 'FAILED', 'REJECTED'];

export default function AdminRefundsPage() {
  const [refunds, setRefunds] = useState<RefundSummaryItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRefunds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await PaymentsService.listAdminRefunds({
        page,
        limit: 20,
        status: (statusFilter || undefined) as RefundStatusType | undefined,
      });
      setRefunds(res.items || []);
      setTotalPages(Math.max(1, res.totalPages || 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load refunds');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadRefunds();
  }, [loadRefunds]);

  const handleRetry = async (refundId: string) => {
    setRetryingId(refundId);
    setError(null);
    try {
      await AdminDashboardService.retryRefund(refundId);
      await loadRefunds();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund retry failed');
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Refund Management</h1>
          <p className="text-sm text-ink-muted">
            Monitor Razorpay refund lifecycles, provider statuses, and retry failed refunds
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            {REFUND_STATUSES.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={loadRefunds} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {error && <ErrorState title="Refund error" message={error} onRetry={loadRefunds} />}

      {loading && refunds.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : refunds.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState title="No refunds found" description="No refund records match your filter." />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-xs uppercase text-ink-muted">
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Provider Ref</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {refunds.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-bold text-ink">{r.orderNumber || r.orderId}</td>
                      <td className="px-4 py-3 text-right font-bold">{formatINR(r.amount)}</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={r.status === 'PROCESSED' || r.status === 'COMPLETED' ? 'brand' : 'neutral'}
                          className={
                            r.status === 'FAILED' ? 'bg-red-100 text-red-700 text-[10px]' : 'text-[10px]'
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                        {r.providerRefundId || '—'}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-xs text-ink-secondary">
                        {r.reason || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted">
                        {new Date(r.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {r.status === 'FAILED' && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={retryingId === r.id}
                            onClick={() => handleRetry(r.id)}
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Retry
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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
    </div>
  );
}
