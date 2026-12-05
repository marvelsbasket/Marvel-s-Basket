'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import {
  AdminAuditLogItem,
  AdminDashboardService,
} from '@/features/admin/services/admin-dashboard.service';
import { Badge, Button, Card, CardContent, Dialog, Input } from '@/components/ui';
import { EmptyState, ErrorState, Spinner } from '@/components/feedback';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogItem | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await AdminDashboardService.listAuditLogs({
        page,
        limit: 20,
        search: search.trim() || undefined,
        entityType: entityType || undefined,
      });
      setLogs(res.items);
      setTotalPages(res.meta.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, search, entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Audit Logs</h1>
          <p className="text-sm text-ink-muted">
            Immutable administrative and operational audit trail (sensitive fields redacted)
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadLogs} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-semibold"
        >
          <option value="">All Resource Types</option>
          <option value="User">User / Customer</option>
          <option value="Seller">Seller / Store</option>
          <option value="SellerProfile">SellerProfile</option>
          <option value="Refund">Refund</option>
          <option value="PlatformSetting">PlatformSetting</option>
        </select>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            placeholder="Search action or entity ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
      </div>

      {error && <ErrorState title="Audit log error" message={error} onRetry={loadLogs} />}

      {loading && logs.length === 0 ? (
        <div className="flex h-48 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : logs.length === 0 ? (
        <Card>
          <CardContent className="p-8">
            <EmptyState title="No audit events" description="No audit records match your filters." />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle text-xs uppercase text-ink-muted">
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-subtle/60">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                        {new Date(log.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral" className="text-[10px]">
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className="font-semibold text-ink">{log.entityType}</span>
                        <span className="ml-1 font-mono text-ink-muted">{log.entityId.slice(0, 8)}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        {log.actor?.name || log.actor?.email || 'System'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedLog(log)}>
                          Inspect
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

      <Dialog
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title={`Audit Event: ${selectedLog?.action ?? ''}`}
        maxWidth="2xl"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-3">
              <div>
                <p className="text-ink-muted">Resource</p>
                <p className="font-semibold text-ink">
                  {selectedLog.entityType} ({selectedLog.entityId})
                </p>
              </div>
              <div>
                <p className="text-ink-muted">Actor</p>
                <p className="font-semibold text-ink">
                  {selectedLog.actor?.name || selectedLog.actor?.email || 'System'}
                </p>
              </div>
            </div>

            {selectedLog.oldValues !== null && selectedLog.oldValues !== undefined && (
              <div>
                <p className="mb-1 font-semibold text-ink-muted">Before Snapshot</p>
                <pre className="max-h-40 overflow-auto rounded-lg bg-surface-subtle p-3 font-mono text-[11px]">
                  {JSON.stringify(selectedLog.oldValues, null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.newValues !== null && selectedLog.newValues !== undefined && (
              <div>
                <p className="mb-1 font-semibold text-ink-muted">After / Metadata Snapshot</p>
                <pre className="max-h-40 overflow-auto rounded-lg bg-surface-subtle p-3 font-mono text-[11px]">
                  {JSON.stringify(selectedLog.newValues, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
