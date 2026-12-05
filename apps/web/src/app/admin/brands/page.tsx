'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BrandItem } from '@marvels-basket/shared';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { AdminCatalogService } from '@/features/catalog/services/admin-catalog.service';
import { Badge, Button, Card, CardContent, Dialog, Input } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';

export default function AdminBrandsPage() {
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await AdminCatalogService.listBrands();
      setBrands(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load brands');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await AdminCatalogService.createBrand({
        name: name.trim(),
        slug:
          slug.trim() ||
          name
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-'),
      });
      setCreateOpen(false);
      setName('');
      setSlug('');
      await loadBrands();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create brand');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await AdminCatalogService.deleteBrand(id);
      await loadBrands();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete brand');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Master Brands</h1>
          <p className="text-sm text-ink-muted">Manage platform-approved catalog brands</p>
        </div>
        <div className="flex gap-2">
          <Button variant="brand" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" /> Add Brand
          </Button>
          <Button variant="outline" size="sm" onClick={loadBrands} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {error && <ErrorState title="Brand error" message={error} onRetry={loadBrands} />}

      {loading && brands.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : brands.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState title="No brands yet" description="Create your first master catalog brand." />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-xs uppercase text-ink-muted">
                    <th className="px-4 py-3">Brand</th>
                    <th className="px-4 py-3">Slug</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {brands.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-semibold text-ink">{b.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">{b.slug}</td>
                      <td className="px-4 py-3">
                        <Badge variant={b.isActive ? 'brand' : 'neutral'} className="text-[10px]">
                          {b.isActive ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(b.id)}>
                          <Trash2 className="h-4 w-4 text-red-600" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Master Brand">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            placeholder="Brand Name (e.g. Amul)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Input
            placeholder="Slug (optional, auto-generated)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? 'Creating...' : 'Create Brand'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
