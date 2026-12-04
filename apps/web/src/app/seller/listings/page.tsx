'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { SellerListingItem } from '@marvels-basket/shared';
import { Eye, Pause, Play, Plus, RefreshCw, Search, Tag } from 'lucide-react';
import { SellerService } from '@/features/seller/services/seller.service';
import { InventoryService } from '@/features/inventory/services/inventory.service';
import { CatalogBrowseModal } from '@/features/inventory/components/catalog-browse-modal';
import { EditPriceModal } from '@/features/inventory/components/edit-price-modal';
import { Badge, Button, Card, CardContent, Input } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';
import { formatINR } from '@/lib/utils/currency';

const STATUS_TABS = [
  { label: 'All', value: '' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Paused', value: 'PAUSED' },
  { label: 'Out of Stock', value: 'OUT_OF_STOCK' },
];

export default function SellerListingsPage() {
  const [storeId, setStoreId] = useState<string | null>(null);
  const [listings, setListings] = useState<SellerListingItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [priceListing, setPriceListing] = useState<SellerListingItem | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let sid = storeId;
      if (!sid) {
        const status = await SellerService.getMyStatus();
        sid = status?.sellerId ?? null;
        setStoreId(sid);
      }
      if (!sid) return;

      const res = await InventoryService.getListings(sid, {
        page,
        limit: 20,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      setListings(res.items || []);
      setTotalPages(Math.max(1, res.totalPages || 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load listings');
    } finally {
      setLoading(false);
    }
  }, [storeId, page, statusFilter, search]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const handleToggleStatus = async (item: SellerListingItem) => {
    if (!storeId) return;
    const nextStatus = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setTogglingId(item.id);
    try {
      await InventoryService.updateListingStatus(storeId, item.id, { status: nextStatus });
      await loadListings();
    } finally {
      setTogglingId(null);
    }
  };

  if (loading && listings.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error && listings.length === 0) {
    return <ErrorState title="Could not load listings" message={error} onRetry={loadListings} />;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Catalog & Listings</h1>
          <p className="text-sm text-ink-muted">
            Add products from the master catalog and manage your store prices & availability
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="brand" onClick={() => setShowCatalogModal(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Listing from Catalog
          </Button>
          <Button variant="outline" size="sm" onClick={loadListings} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.value
                  ? 'bg-forest text-white'
                  : 'border border-border bg-white text-ink-secondary hover:bg-surface'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search by product name or SKU..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
      </div>

      {/* Listings Table */}
      <Card>
        <CardContent className="p-0">
          {listings.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No listings found"
                description="Browse the master catalog to add your first store product listing."
                actionLabel="Browse Master Catalog"
                onAction={() => setShowCatalogModal(true)}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-xs uppercase text-ink-muted">
                    <th className="px-4 py-3">Product & Variant</th>
                    <th className="px-4 py-3 text-right">Selling Price</th>
                    <th className="px-4 py-3 text-right">MRP</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {listings.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-subtle/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">
                          {item.productName || 'Product'}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {item.variantName || 'Standard'} · SKU:{' '}
                          {item.sellerSku || item.sku || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-ink">
                        {formatINR(item.sellingPrice)}
                      </td>
                      <td className="px-4 py-3 text-right text-ink-muted">
                        {formatINR(item.mrp)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {item.availableStock ?? 0}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={item.status === 'ACTIVE' ? 'brand' : 'neutral'}
                          className="text-[10px]"
                        >
                          {item.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPriceListing(item)}
                            title="Edit price"
                          >
                            <Tag className="h-3.5 w-3.5" />
                          </Button>
                          {(item.status === 'ACTIVE' || item.status === 'PAUSED') && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={togglingId === item.id}
                              onClick={() => handleToggleStatus(item)}
                              title={item.status === 'ACTIVE' ? 'Pause listing' : 'Activate listing'}
                            >
                              {item.status === 'ACTIVE' ? (
                                <Pause className="h-3.5 w-3.5" />
                              ) : (
                                <Play className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                          <Link href={`/seller/listings/${item.id}`}>
                            <Button variant="ghost" size="sm" title="View listing">
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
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

      {storeId && (
        <>
          <CatalogBrowseModal
            isOpen={showCatalogModal}
            onClose={() => setShowCatalogModal(false)}
            storeId={storeId}
            onSuccess={loadListings}
          />
          <EditPriceModal
            isOpen={!!priceListing}
            onClose={() => setPriceListing(null)}
            listing={priceListing}
            storeId={storeId}
            onSuccess={loadListings}
          />
        </>
      )}
    </div>
  );
}
