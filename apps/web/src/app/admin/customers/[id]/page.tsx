'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Ban, CheckCircle2 } from 'lucide-react';
import {
  AdminCustomerDetail,
  AdminDashboardService,
} from '@/features/admin/services/admin-dashboard.service';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Dialog, Textarea } from '@/components/ui';
import { ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

export default function AdminCustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const customerId = params?.id;

  const [customer, setCustomer] = useState<AdminCustomerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalAction, setModalAction] = useState<'suspend' | 'reactivate' | null>(null);
  const [reason, setReason] = useState('');
  const [acting, setActing] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!customerId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await AdminDashboardService.getCustomerDetail(customerId);
      setCustomer(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer details');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleConfirmAction = async () => {
    if (!customer || !modalAction || reason.trim().length < 5) return;
    setActing(true);
    setError(null);
    try {
      if (modalAction === 'suspend') {
        await AdminDashboardService.suspendCustomer(customer.id, reason.trim());
      } else {
        await AdminDashboardService.reactivateCustomer(customer.id, reason.trim());
      }
      setModalAction(null);
      setReason('');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account action failed');
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !customer) {
    return <ErrorState title="Customer not found" message={error} onRetry={loadDetail} />;
  }

  if (!customer) return null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/admin/customers">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Customers
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-ink">{customer.name || customer.email}</h1>
            <p className="text-xs text-ink-muted">
              {customer.email} · {customer.phoneMasked || 'No phone'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={customer.status === 'ACTIVE' ? 'brand' : 'neutral'}>
            {customer.status}
          </Badge>
          {customer.status === 'ACTIVE' ? (
            <Button variant="destructive" size="sm" onClick={() => setModalAction('suspend')}>
              <Ban className="mr-1.5 h-4 w-4" /> Suspend Account
            </Button>
          ) : (
            <Button variant="brand" size="sm" onClick={() => setModalAction('reactivate')}>
              <CheckCircle2 className="mr-1.5 h-4 w-4" /> Reactivate Account
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Total Orders</p>
            <p className="text-lg font-extrabold text-ink">{customer.counts.orders}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Saved Addresses</p>
            <p className="text-lg font-extrabold text-ink">{customer.counts.addresses}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Reviews Posted</p>
            <p className="text-lg font-extrabold text-ink">{customer.counts.reviews}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-ink-muted">Total Refunded</p>
            <p className="text-lg font-extrabold text-ink">
              {formatINR(customer.counts.refundedAmount)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Recent Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {customer.recentOrders.length === 0 ? (
              <p className="text-xs text-ink-muted">No orders placed yet.</p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {customer.recentOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-bold text-ink">{o.orderNumber}</p>
                      <p className="text-ink-muted">{o.storeNameSnapshot || 'Store'}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">{formatINR(o.totalAmount)}</p>
                      <Badge variant="neutral" className="mt-0.5 text-[10px]">
                        {o.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Administrative Audit History</CardTitle>
          </CardHeader>
          <CardContent>
            {customer.auditHistory.length === 0 ? (
              <p className="text-xs text-ink-muted">No administrative actions recorded.</p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {customer.auditHistory.map((a) => (
                  <div key={a.id} className="py-2.5">
                    <p className="font-bold text-ink">{a.action}</p>
                    <p className="text-ink-muted">
                      By {a.actor?.name || 'Admin'} ·{' '}
                      {new Date(a.createdAt).toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        isOpen={!!modalAction}
        onClose={() => {
          setModalAction(null);
          setReason('');
        }}
        title={
          modalAction === 'suspend' ? 'Suspend Customer Account' : 'Reactivate Customer Account'
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-muted">
            {modalAction === 'suspend'
              ? 'Suspending this account revokes active sessions while preserving all historical order and financial records.'
              : 'Reactivating this account restores customer login and ordering access.'}
          </p>
          <Textarea
            placeholder="Mandatory administrative reason (min 5 characters)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalAction(null)}>
              Cancel
            </Button>
            <Button
              variant={modalAction === 'suspend' ? 'destructive' : 'brand'}
              disabled={acting || reason.trim().length < 5}
              onClick={handleConfirmAction}
            >
              {acting ? 'Processing...' : 'Confirm'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
