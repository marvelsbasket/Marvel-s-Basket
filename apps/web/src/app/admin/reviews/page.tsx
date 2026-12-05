'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AdminReviewItem, ReviewReportItem, ReviewStatusType } from '@marvels-basket/shared';
import { Check, EyeOff, RefreshCw, RotateCcw, X } from 'lucide-react';
import { ReviewsService } from '@/features/reviews/services/reviews.service';
import { Badge, Button, Card, CardContent, Dialog, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';

export default function AdminReviewsPage() {
  const [tab, setTab] = useState<'reviews' | 'reports'>('reviews');
  const [statusFilter, setStatusFilter] = useState('');
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [reports, setReports] = useState<ReviewReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (tab === 'reviews') {
        const res = await ReviewsService.listAdminReviews({
          status: (statusFilter || undefined) as ReviewStatusType | undefined,
          limit: 25,
        });
        setReviews(res.items || []);
      } else {
        const res = await ReviewsService.listReports({ status: 'OPEN', limit: 25 });
        setReports(res.items || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reviews');
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleModerate = async (
    id: string,
    action: 'approve' | 'hide' | 'restore',
  ) => {
    try {
      if (action === 'approve') await ReviewsService.approveReview(id);
      if (action === 'hide') await ReviewsService.hideReview(id, 'Hidden by moderator');
      if (action === 'restore') await ReviewsService.restoreReview(id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Moderation failed');
    }
  };

  const handleReject = async () => {
    if (!rejectId || !rejectReason.trim()) return;
    try {
      await ReviewsService.rejectReview(rejectId, rejectReason.trim());
      setRejectId(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed');
    }
  };

  const handleResolveReport = async (
    reportId: string,
    reviewId: string,
    action: 'DISMISS' | 'HIDE_REVIEW',
  ) => {
    try {
      if (action === 'HIDE_REVIEW') {
        await ReviewsService.hideReview(reviewId, 'Hidden after abuse report');
      }
      await ReviewsService.resolveReport(
        reportId,
        action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED',
        action === 'DISMISS' ? 'Dismissed by admin' : 'Review hidden after report',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve report');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Review Moderation</h1>
          <p className="text-sm text-ink-muted">
            Moderate verified-purchase product reviews and resolve abuse reports
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('reviews')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === 'reviews' ? 'bg-forest text-white' : 'bg-white text-ink-secondary'
            }`}
          >
            All Reviews
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === 'reports' ? 'bg-forest text-white' : 'bg-white text-ink-secondary'
            }`}
          >
            Open Reports
          </button>
        </div>

        {tab === 'reviews' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-border bg-white px-3 py-1.5 text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PENDING">Pending</option>
            <option value="HIDDEN">Hidden</option>
            <option value="REJECTED">Rejected</option>
          </select>
        )}
      </div>

      {error && <ErrorState title="Moderation error" message={error} onRetry={loadData} />}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : tab === 'reviews' ? (
        reviews.length === 0 ? (
          <Card>
            <CardContent className="p-8">
              <EmptyState title="No reviews found" description="No reviews match the current filter." />
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">{r.productName || 'Product'}</span>
                      <Badge variant="brand" className="text-[10px]">
                        {r.rating} ★
                      </Badge>
                      <Badge variant="neutral" className="text-[10px]">
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-ink-secondary">{r.comment || '(No comment)'}</p>
                    <p className="text-xs text-ink-muted">
                      By {r.authorName || 'Customer'} · {new Date(r.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {r.status !== 'APPROVED' && (
                      <Button variant="brand" size="sm" onClick={() => handleModerate(r.id, 'approve')}>
                        <Check className="mr-1 h-3.5 w-3.5" /> Approve
                      </Button>
                    )}
                    {r.status === 'APPROVED' && (
                      <Button variant="outline" size="sm" onClick={() => handleModerate(r.id, 'hide')}>
                        <EyeOff className="mr-1 h-3.5 w-3.5" /> Hide
                      </Button>
                    )}
                    {r.status === 'HIDDEN' && (
                      <Button variant="outline" size="sm" onClick={() => handleModerate(r.id, 'restore')}>
                        <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restore
                      </Button>
                    )}
                    {r.status !== 'REJECTED' && (
                      <Button variant="destructive" size="sm" onClick={() => setRejectId(r.id)}>
                        <X className="mr-1 h-3.5 w-3.5" /> Reject
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : reports.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState title="No open reports" description="All reported reviews have been resolved." />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <Card key={rep.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <Badge variant="neutral" className="text-[10px]">
                    {rep.reason}
                  </Badge>
                  <p className="text-sm font-medium text-ink">
                    {rep.reason || 'Reported for review'}
                  </p>
                  <p className="text-xs text-ink-muted">
                    Reported on {new Date(rep.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleResolveReport(rep.id, rep.reviewId, 'DISMISS')}
                  >
                    Dismiss
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleResolveReport(rep.id, rep.reviewId, 'HIDE_REVIEW')}
                  >
                    Hide Review
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog isOpen={!!rejectId} onClose={() => setRejectId(null)} title="Reject Review">
        <div className="space-y-4">
          <Textarea
            placeholder="Mandatory rejection reason..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectId(null)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={!rejectReason.trim()} onClick={handleReject}>
              Confirm Reject
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
