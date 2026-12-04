'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, FileCheck, Landmark, Lock, Save, Store, User } from 'lucide-react';
import { useAuth } from '@/features/auth/context/auth-context';
import { SellerService } from '@/features/seller/services/seller.service';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui';
import { Spinner } from '@/components/feedback';

type SettingsTab = 'profile' | 'hours' | 'bank' | 'kyc' | 'security';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function SellerSettingsPage() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Business Hours
  const [hours, setHours] = useState<
    Array<{ dayOfWeek: number; openingTime: string; closingTime: string; isClosed: boolean }>
  >([]);

  // Bank Details
  const [bank, setBank] = useState<{
    verificationStatus: string;
    bankAccountHolderName: string | null;
    bankAccountNumberMasked: string | null;
    bankIfscCode: string | null;
    bankName: string | null;
    bankAccountType: string | null;
    upiId: string | null;
    lastUpdateRequestAt: string | null;
  } | null>(null);
  const [bankForm, setBankForm] = useState({
    bankAccountHolderName: '',
    bankAccountNumber: '',
    bankIfscCode: '',
    bankName: '',
    bankAccountType: 'CURRENT',
    upiId: '',
    reason: '',
  });

  // KYC Docs
  const [docs, setDocs] = useState<
    Array<{
      id: string;
      documentType: string;
      verificationStatus: string;
      rejectionReason?: string | null;
      signedPreviewUrl?: string;
    }>
  >([]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [hrsRes, bankRes, docsRes] = await Promise.allSettled([
        SellerService.getBusinessHours(),
        SellerService.getBankDetails(),
        SellerService.listDocuments(),
      ]);
      if (hrsRes.status === 'fulfilled') setHours(hrsRes.value);
      if (bankRes.status === 'fulfilled') setBank(bankRes.value);
      if (docsRes.status === 'fulfilled') setDocs(docsRes.value);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveHours = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await SellerService.updateBusinessHours(hours);
      setHours(updated);
      setMessage('Store business hours updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save business hours');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestBankUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await SellerService.requestBankUpdate(bankForm);
      setMessage(res.message);
      setBankForm({
        bankAccountHolderName: '',
        bankAccountNumber: '',
        bankIfscCode: '',
        bankName: '',
        bankAccountType: 'CURRENT',
        upiId: '',
        reason: '',
      });
      await loadSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit bank update request');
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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">Account & Store Settings</h1>
        <p className="text-sm text-ink-muted">
          Manage your profile, operating hours, bank details, KYC documents, and security
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {[
          { id: 'profile', label: 'Account & Store', icon: User },
          { id: 'hours', label: 'Business Hours', icon: Clock },
          { id: 'bank', label: 'Bank Details', icon: Landmark },
          { id: 'kyc', label: 'Documents & KYC', icon: FileCheck },
          { id: 'security', label: 'Security', icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as SettingsTab);
                setMessage(null);
                setError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === t.id
                  ? 'bg-forest text-white'
                  : 'bg-white text-ink-secondary hover:bg-surface'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-brand">
          {message}
        </div>
      )}

      {tab === 'profile' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Account & Store Overview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-ink-muted">Account Holder</p>
                <p className="font-semibold text-ink">{user?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Email</p>
                <p className="font-semibold text-ink">{user?.email || '—'}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/seller/store">
                <Button variant="brand" size="sm">
                  <Store className="mr-1.5 h-4 w-4" /> Edit Store Profile & Radius
                </Button>
              </Link>
              <Link href="/seller/profile">
                <Button variant="outline" size="sm">
                  View Merchant Profile
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {tab === 'hours' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base font-bold">Weekly Store Hours (IST)</CardTitle>
            <Button variant="brand" size="sm" disabled={saving} onClick={handleSaveHours}>
              <Save className="mr-1.5 h-4 w-4" /> {saving ? 'Saving...' : 'Save Hours'}
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {hours.map((h, idx) => (
              <div
                key={h.dayOfWeek}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm"
              >
                <span className="w-28 font-semibold text-ink">{DAY_NAMES[h.dayOfWeek]}</span>
                <label className="flex items-center gap-2 text-xs text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={h.isClosed}
                    onChange={(e) => {
                      const next = [...hours];
                      next[idx] = { ...h, isClosed: e.target.checked };
                      setHours(next);
                    }}
                  />
                  Closed
                </label>
                {!h.isClosed && (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={h.openingTime}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...h, openingTime: e.target.value };
                        setHours(next);
                      }}
                      className="w-32"
                    />
                    <span className="text-xs text-ink-muted">to</span>
                    <Input
                      type="time"
                      value={h.closingTime}
                      onChange={(e) => {
                        const next = [...hours];
                        next[idx] = { ...h, closingTime: e.target.value };
                        setHours(next);
                      }}
                      className="w-32"
                    />
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'bank' && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base font-bold">Verified Payout Bank Account</CardTitle>
              <Badge variant="brand">{bank?.verificationStatus || 'VERIFIED'}</Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
              <div>
                <p className="text-xs text-ink-muted">Account Holder</p>
                <p className="font-semibold text-ink">{bank?.bankAccountHolderName || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Account Number (Masked)</p>
                <p className="font-mono font-bold text-ink">
                  {bank?.bankAccountNumberMasked || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">IFSC & Bank</p>
                <p className="font-semibold text-ink">
                  {bank?.bankIfscCode || '—'} · {bank?.bankName || '—'}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base font-bold">Request Bank Account Change</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRequestBankUpdate} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    placeholder="Account Holder Name"
                    value={bankForm.bankAccountHolderName}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, bankAccountHolderName: e.target.value })
                    }
                    required
                  />
                  <Input
                    placeholder="Account Number (9-18 digits)"
                    value={bankForm.bankAccountNumber}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, bankAccountNumber: e.target.value })
                    }
                    required
                  />
                  <Input
                    placeholder="IFSC Code (e.g. HDFC0001234)"
                    value={bankForm.bankIfscCode}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, bankIfscCode: e.target.value.toUpperCase() })
                    }
                    required
                  />
                  <Input
                    placeholder="Bank Name"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    required
                  />
                </div>
                <Input
                  placeholder="Reason for update (optional)"
                  value={bankForm.reason}
                  onChange={(e) => setBankForm({ ...bankForm, reason: e.target.value })}
                />
                <Button type="submit" variant="brand" disabled={saving}>
                  {saving ? 'Submitting...' : 'Submit Bank Update Request'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'kyc' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Submitted KYC Documents</CardTitle>
          </CardHeader>
          <CardContent>
            {docs.length === 0 ? (
              <p className="text-sm text-ink-muted">No KYC documents found.</p>
            ) : (
              <div className="divide-y divide-border">
                {docs.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-semibold text-ink">{doc.documentType}</p>
                      {doc.rejectionReason && (
                        <p className="text-xs text-red-600">{doc.rejectionReason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={doc.verificationStatus === 'VERIFIED' ? 'brand' : 'neutral'}
                        className="text-[10px]"
                      >
                        {doc.verificationStatus}
                      </Badge>
                      {doc.signedPreviewUrl && (
                        <a
                          href={doc.signedPreviewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-brand hover:underline"
                        >
                          Signed Preview
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'security' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-bold">Account Security</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-ink-muted">
              Manage your password and active session. Password resets are handled securely via
              verified email OTP.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/forgot-password">
                <Button variant="outline" size="sm">
                  Change / Reset Password
                </Button>
              </Link>
              <Button variant="destructive" size="sm" onClick={() => logout()}>
                Sign Out of This Session
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
