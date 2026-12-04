'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { OrderDetailResponse } from '@marvels-basket/shared';
import { ArrowLeft, Check, PackageCheck, Truck, X } from 'lucide-react';
import { OrdersService } from '@/features/orders/services/orders.service';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  Textarea,
} from '@/components/ui';
import { ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

export default function SellerOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id;

  const [order, setOrder] = useState<OrderDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [acting, setActing] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await OrdersService.getSellerOrderDetail(orderId);
      setOrder(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load order detail');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  const handleAction = async (action: 'accept' | 'pack' | 'dispatch') => {
    if (!order) return;
    setActing(true);
    try {
      if (action === 'accept') await OrdersService.acceptOrder(order.id);
      if (action === 'pack') await OrdersService.packOrder(order.id);
      if (action === 'dispatch') await OrdersService.dispatchOrder(order.id);
      await loadOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActing(false);
    }
  };

  const handleReject = async () => {
    if (!order || !rejectReason.trim()) return;
    setActing(true);
    try {
      await OrdersService.rejectOrder(order.id, rejectReason.trim());
      setRejectOpen(false);
      setRejectReason('');
      await loadOrder();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed');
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

  if (error && !order) {
    return <ErrorState title="Order not found" message={error} onRetry={loadOrder} />;
  }

  if (!order) return null;

  const addr = order.addressSnapshot;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/seller/orders">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              All Orders
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold text-ink">{order.orderNumber}</h1>
            <p className="text-xs text-ink-muted">
              Placed on {new Date(order.createdAt).toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="brand">{order.status}</Badge>
          <Badge variant="neutral">
            {order.paymentMethod} · {order.paymentStatus}
          </Badge>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Action Bar */}
      {(order.status === 'PENDING' || order.status === 'CONFIRMED' || order.status === 'PACKED') && (
        <Card className="border-brand/20 bg-emerald-50/40">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm font-semibold text-ink">
              Fulfillment Action Required
            </p>
            <div className="flex flex-wrap gap-2">
              {order.status === 'PENDING' && (
                <>
                  <Button
                    variant="brand"
                    size="sm"
                    disabled={acting}
                    onClick={() => handleAction('accept')}
                  >
                    <Check className="mr-1.5 h-4 w-4" /> Accept Order
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={acting}
                    onClick={() => setRejectOpen(true)}
                  >
                    <X className="mr-1.5 h-4 w-4" /> Reject Order
                  </Button>
                </>
              )}
              {order.status === 'CONFIRMED' && (
                <Button
                  variant="brand"
                  size="sm"
                  disabled={acting}
                  onClick={() => handleAction('pack')}
                >
                  <PackageCheck className="mr-1.5 h-4 w-4" /> Mark Packed
                </Button>
              )}
              {order.status === 'PACKED' && (
                <Button
                  variant="brand"
                  size="sm"
                  disabled={acting}
                  onClick={() => handleAction('dispatch')}
                >
                  <Truck className="mr-1.5 h-4 w-4" /> Dispatch Order
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Items & Delivery */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base font-bold">Order Items ({order.items.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{item.productNameSnapshot}</p>
                    <p className="text-xs text-ink-muted">
                      {item.variantNameSnapshot || 'Standard'} · Qty: {item.quantity} ×{' '}
                      {formatINR(item.unitPrice)}
                    </p>
                  </div>
                  <span className="font-bold text-ink">{formatINR(item.totalAmount)}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
              <div className="flex justify-between text-ink-muted">
                <span>Subtotal</span>
                <span>{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Delivery Fee</span>
                <span>{formatINR(order.deliveryFee)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-brand">
                  <span>Discount</span>
                  <span>-{formatINR(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-ink">
                <span>Total Order Value</span>
                <span>{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Fulfillment & Delivery</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-ink-muted">Delivery Destination</p>
              {addr ? (
                <div className="mt-1 text-ink-secondary">
                  <p className="font-semibold text-ink">{addr.recipientName}</p>
                  <p>{addr.addressLine1}</p>
                  {addr.addressLine2 && <p>{addr.addressLine2}</p>}
                  <p>
                    {addr.city}, {addr.state} {addr.postalCode}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-ink-muted">Address snapshot unavailable</p>
              )}
            </div>

            {order.notes && (
              <div>
                <p className="text-xs font-semibold uppercase text-ink-muted">Customer Notes</p>
                <p className="mt-1 rounded-lg bg-surface-subtle p-2.5 text-xs text-ink">
                  {order.notes}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold uppercase text-ink-muted">Delivery Status</p>
              <Badge variant="neutral" className="mt-1">
                {order.deliveryStatus}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog
        isOpen={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title={`Reject Order ${order.orderNumber}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-muted">
            Rejecting this order will restore reserved inventory and initiate a customer refund if
            prepaid. Please provide a clear reason.
          </p>
          <Textarea
            placeholder="e.g., Item damaged or unavailable in store..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={acting || !rejectReason.trim()}
              onClick={handleReject}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
