'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  SellerDashboardService,
  SellerSettlement,
  SellerSettlementDetail,
} from '@/features/seller/services/seller-dashboard.service';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
} from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const SETTLEMENT_STATUSES = ['', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ON_HOLD'];

export default function SellerSettlementsPage() {
  const [settlements, setSettlements] = useState<SellerSettlement[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<SellerSettlementDetail | null>(null);

  const loadSettlements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await SellerDashboardService.getSettlements({
        page,
        limit: 15,
        status: statusFilter || undefined,
      });
      setSettlements(res.items);
      setTotalPages(Math.max(1, res.meta.totalPages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settlements');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadSettlements();
  }, [loadSettlements]);

  const openDetail = async (id: string) => {
    try {
      const detail = await SellerDashboardService.getSettlementDetail(id);
      setSelectedDetail(detail);
    } catch {
      // ignore
    }
  };

  if (loading && settlements.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && settlements.length === 0) {
    return (
      <ErrorState title="Could not load settlements" message={error} onRetry={loadSettlements} />
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Settlement History</h1>
          <p className="text-sm text-ink-muted">
            Batch payout records, UTR references, and settlement line items
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold text-ink"
          >
            <option value="">All Statuses</option>
            {SETTLEMENT_STATUSES.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <Button variant="outline" size="sm" onClick={loadSettlements} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-bold">Payout Batches</CardTitle>
        </CardHeader>
        <CardContent>
          {settlements.length === 0 ? (
            <EmptyState
              title="No settlements found"
              description="Completed and pending payout batches will appear here."
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs uppercase text-ink-muted">
                      <th className="py-2 pr-4">Reference</th>
                      <th className="py-2 pr-4">Period</th>
                      <th className="py-2 pr-4 text-right">Gross</th>
                      <th className="py-2 pr-4 text-right">Commission</th>
                      <th className="py-2 pr-4 text-right">Net Payout</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">UTR / Ref</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {settlements.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4 font-bold text-ink">{s.settlementNumber}</td>
                        <td className="py-3 pr-4 text-xs text-ink-muted">
                          {new Date(s.periodStart).toLocaleDateString('en-IN')} –{' '}
                          {new Date(s.periodEnd).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 pr-4 text-right">{formatINR(s.grossAmount)}</td>
                        <td className="py-3 pr-4 text-right text-red-600">
                          -{formatINR(s.commissionAmount)}
                        </td>
                        <td className="py-3 pr-4 text-right font-bold text-forest">
                          {formatINR(s.netAmount)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            variant={s.status === 'COMPLETED' ? 'brand' : 'neutral'}
                            className="text-[10px]"
                          >
                            {s.status}
                          </Badge>
                          {s.holdReason && (
                            <p className="mt-0.5 text-[11px] text-amber-700">{s.holdReason}</p>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-ink-muted">
                          {s.utrNumber || '—'}
                        </td>
                        <td className="py-3 text-right">
                          <Button variant="ghost" size="sm" onClick={() => openDetail(s.id)}>
                            Details
                          </Button>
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

      <Dialog
        isOpen={!!selectedDetail}
        onClose={() => setSelectedDetail(null)}
        title={`Settlement ${selectedDetail?.settlementNumber ?? ''}`}
        maxWidth="2xl"
      >
        {selectedDetail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-ink-muted">Gross</p>
                <p className="font-bold">{formatINR(selectedDetail.grossAmount)}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Commission</p>
                <p className="font-bold text-red-600">
                  -{formatINR(selectedDetail.commissionAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Refunds</p>
                <p className="font-bold text-red-600">
                  -{formatINR(selectedDetail.refundDeductions)}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Net Payout</p>
                <p className="font-bold text-forest">{formatINR(selectedDetail.netAmount)}</p>
              </div>
            </div>

            <div className="max-h-64 divide-y divide-border overflow-y-auto">
              {selectedDetail.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <p className="font-semibold text-ink">{item.description}</p>
                    <p className="text-ink-muted">
                      {item.entryType} {item.orderNumber ? `· ${item.orderNumber}` : ''}
                    </p>
                  </div>
                  <span className="font-bold text-ink">{formatINR(item.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
