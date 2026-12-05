'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  AdminDashboardService,
  AdminPlatformSetting,
} from '@/features/admin/services/admin-dashboard.service';
import { Badge, Button, Card, CardContent, Dialog, Input, Textarea } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.roles?.includes('SUPER_ADMIN') ?? false;

  const [settings, setSettings] = useState<AdminPlatformSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPlatformSetting | null>(null);
  const [jsonValue, setJsonValue] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await AdminDashboardService.listPlatformSettings();
      setSettings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load platform settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const openEditor = (s: AdminPlatformSetting) => {
    setEditing(s);
    setJsonValue(JSON.stringify(s.value, null, 2));
    setReason('');
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || reason.trim().length < 5) return;
    let parsedValue: unknown;
    try {
      parsedValue = JSON.parse(jsonValue);
    } catch {
      setError('Value must be valid JSON (e.g., 149, true, "value", or {"key": "val"})');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await AdminDashboardService.updatePlatformSetting(editing.key, {
        value: parsedValue,
        reason: reason.trim(),
      });
      setEditing(null);
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update setting');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Platform Configuration</h1>
          <p className="text-sm text-ink-muted">
            Validated non-secret marketplace settings (Super Admin required for mutations)
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadSettings} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {!isSuperAdmin && (
        <Card className="border-amber-200 bg-amber-50/70">
          <CardContent className="flex items-center gap-3 p-4 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              You are viewing platform configuration in read-only mode. Modifying platform settings
              requires the <strong>SUPER_ADMIN</strong> role.
            </span>
          </CardContent>
        </Card>
      )}

      {error && <ErrorState title="Configuration error" message={error} onRetry={loadSettings} />}

      {loading && settings.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : settings.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState
              title="No database settings configured"
              description="PlatformSetting records will appear here once seeded or created."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {settings.map((s) => (
            <Card key={s.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-ink">{s.key}</span>
                    <Badge variant="neutral" className="text-[10px]">
                      Updated {new Date(s.updatedAt).toLocaleDateString('en-IN')}
                    </Badge>
                  </div>
                  {s.description && <p className="text-xs text-ink-muted">{s.description}</p>}
                  <pre className="mt-1 rounded-lg bg-surface-subtle px-2.5 py-1.5 font-mono text-xs text-ink">
                    {JSON.stringify(s.value)}
                  </pre>
                </div>

                {isSuperAdmin && (
                  <Button variant="outline" size="sm" onClick={() => openEditor(s)}>
                    Edit Setting
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        isOpen={!!editing}
        onClose={() => setEditing(null)}
        title={`Update Setting: ${editing?.key ?? ''}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              JSON Value
            </label>
            <Textarea
              value={jsonValue}
              onChange={(e) => setJsonValue(e.target.value)}
              rows={4}
              className="font-mono text-xs"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-secondary">
              Mandatory Audit Reason
            </label>
            <Input
              placeholder="Explain why this setting is being changed..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving || reason.trim().length < 5}>
              <Save className="mr-1.5 h-4 w-4" /> {saving ? 'Saving...' : 'Save & Audit'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
