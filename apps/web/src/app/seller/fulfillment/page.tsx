'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { OrderStatusType, OrderSummaryItem } from '@marvels-basket/shared';
import { Check, ClipboardCheck, PackageCheck, RefreshCw, Truck } from 'lucide-react';
import { OrdersService } from '@/features/orders/services/orders.service';
import { Badge, Button, Card, CardContent } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const FULFILLMENT_TABS: Array<{ label: string; status: OrderStatusType }> = [
  { label: 'Pending Acceptance', status: 'PENDING' },
  { label: 'Preparing (Confirmed)', status: 'CONFIRMED' },
  { label: 'Ready for Pickup / Dispatch', status: 'PACKED' },
  { label: 'Out for Delivery', status: 'OUT_FOR_DELIVERY' },
  { label: 'Fulfillment History', status: 'DELIVERED' },
];

export default function SellerFulfillmentPage() {
  const [activeStatus, setActiveStatus] = useState<OrderStatusType>('CONFIRMED');
  const [orders, setOrders] = useState<OrderSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await OrdersService.listSellerOrders({
        status: activeStatus,
        limit: 25,
      });
      setOrders(res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fulfillment queue');
    } finally {
      setLoading(false);
    }
  }, [activeStatus]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const performStep = async (orderId: string, action: 'accept' | 'pack' | 'dispatch') => {
    setActingId(orderId);
    try {
      if (action === 'accept') await OrdersService.acceptOrder(orderId);
      if (action === 'pack') await OrdersService.packOrder(orderId);
      if (action === 'dispatch') await OrdersService.dispatchOrder(orderId);
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fulfillment transition failed');
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Fulfillment Workspace</h1>
          <p className="text-sm text-ink-muted">
            Prepare, pack, and hand off orders using the authoritative delivery workflow
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/seller/deliveries">
            <Button variant="outline" size="sm">
              <Truck className="mr-1.5 h-4 w-4" />
              Rider Handover Queue
            </Button>
          </Link>
          <Button variant="outline" size="sm" onClick={loadQueue} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {FULFILLMENT_TABS.map((tab) => (
          <button
            key={tab.status}
            type="button"
            onClick={() => setActiveStatus(tab.status)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeStatus === tab.status
                ? 'bg-forest text-white'
                : 'border border-border bg-white text-ink-secondary hover:bg-surface'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <ErrorState title="Fulfillment error" message={error} onRetry={loadQueue} />
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : orders.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState
              title="Queue is clear"
              description="No orders currently in this fulfillment stage."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {orders.map((order) => (
            <Card key={order.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/seller/orders/${order.id}`}
                      className="text-sm font-bold text-ink hover:text-brand hover:underline"
                    >
                      {order.orderNumber}
                    </Link>
                    <Badge variant="neutral" className="text-[10px]">
                      {order.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {order.itemCount} items · {formatINR(order.totalAmount)} ·{' '}
                    {order.paymentMethod}
                  </p>
                  <p className="mt-0.5 text-[11px] text-ink-micro">
                    {new Date(order.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.status === 'PENDING' && (
                    <Button
                      variant="brand"
                      size="sm"
                      disabled={actingId === order.id}
                      onClick={() => performStep(order.id, 'accept')}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Accept
                    </Button>
                  )}
                  {order.status === 'CONFIRMED' && (
                    <Button
                      variant="brand"
                      size="sm"
                      disabled={actingId === order.id}
                      onClick={() => performStep(order.id, 'pack')}
                    >
                      <PackageCheck className="mr-1 h-3.5 w-3.5" /> Mark Packed
                    </Button>
                  )}
                  {order.status === 'PACKED' && (
                    <Button
                      variant="brand"
                      size="sm"
                      disabled={actingId === order.id}
                      onClick={() => performStep(order.id, 'dispatch')}
                    >
                      <ClipboardCheck className="mr-1 h-3.5 w-3.5" /> Ready / Dispatch
                    </Button>
                  )}
                  <Link href={`/seller/orders/${order.id}`}>
                    <Button variant="outline" size="sm">
                      Inspect
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
