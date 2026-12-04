'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { SellerListingItem } from '@marvels-basket/shared';
import { ArrowLeft, Save } from 'lucide-react';
import { SellerService } from '@/features/seller/services/seller.service';
import { InventoryService } from '@/features/inventory/services/inventory.service';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui';
import { ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

export default function SellerListingDetailPage() {
  const params = useParams<{ id: string }>();
  const listingId = params?.id;

  const [storeId, setStoreId] = useState<string | null>(null);
  const [listing, setListing] = useState<SellerListingItem | null>(null);
  const [sellingPrice, setSellingPrice] = useState('');
  const [sellerSku, setSellerSku] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    try {
      const status = await SellerService.getMyStatus();
      const sid = status?.sellerId;
      if (!sid) throw new Error('Seller store not found');
      setStoreId(sid);
      const item = await InventoryService.getListingById(sid, listingId);
      setListing(item);
      setSellingPrice(String(item.sellingPrice));
      setSellerSku(item.sellerSku || '');
      setLowStockThreshold(String(item.lowStockThreshold ?? 5));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load listing');
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId || !listing) return;
    const priceNum = Number(sellingPrice);
    if (Number.isNaN(priceNum) || priceNum <= 0 || priceNum > listing.mrp) {
      setError(`Selling price must be greater than 0 and at most MRP (${formatINR(listing.mrp)})`);
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await InventoryService.updateListing(storeId, listing.id, {
        sellingPrice: priceNum,
        sellerSku: sellerSku.trim() || undefined,
        lowStockThreshold: Number(lowStockThreshold) || 5,
      });
      setMessage('Listing updated successfully.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update listing');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && !listing) {
    return <ErrorState title="Listing not found" message={error} onRetry={loadDetail} />;
  }

  if (!listing) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/seller/listings">
          <Button variant="outline" size="sm">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to Listings
          </Button>
        </Link>
        <Badge variant={listing.status === 'ACTIVE' ? 'brand' : 'neutral'}>{listing.status}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{listing.productName || 'Product Listing'}</CardTitle>
          <p className="text-xs text-ink-muted">
            Master Variant: {listing.variantName || 'Standard'} · Master MRP:{' '}
            {formatINR(listing.mrp)} (Platform-controlled)
          </p>
        </CardHeader>
        <CardContent>
          <div className="mb-6 grid grid-cols-3 gap-3 rounded-xl bg-surface-subtle p-4 text-center">
            <div>
              <p className="text-xs text-ink-muted">Stock on Hand</p>
              <p className="text-lg font-extrabold text-ink">
                {listing.stockOnHand ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Reserved</p>
              <p className="text-lg font-extrabold text-amber-600">
                {listing.reservedStock ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Available</p>
              <p className="text-lg font-extrabold text-brand">
                {listing.availableStock ?? 0}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {message && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-brand">
              {message}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                Selling Price (INR) — Max {formatINR(listing.mrp)}
              </label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                max={listing.mrp}
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                  Seller SKU
                </label>
                <Input value={sellerSku} onChange={(e) => setSellerSku(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                  Low-Stock Alert Threshold
                </label>
                <Input
                  type="number"
                  min="0"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Link href="/seller/inventory">
                <Button type="button" variant="outline">
                  Adjust Stock in Inventory
                </Button>
              </Link>
              <Button type="submit" variant="brand" disabled={saving}>
                <Save className="mr-1.5 h-4 w-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
