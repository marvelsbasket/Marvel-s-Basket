'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  Clock,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuth } from '@/features/auth/context/auth-context';
import { SellerService, SellerStatusOverview } from '@/features/seller/services/seller.service';
import { NotificationsService } from '@/features/notifications/services/notifications.service';
import { Logo } from '@/components/shared/logo';
import { Badge, Button } from '@/components/ui';
import { Spinner } from '@/components/feedback';
import { cn } from '@/lib/utils/cn';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/seller/dashboard', icon: LayoutDashboard },
  { label: 'Store Profile', href: '/seller/store', icon: Store },
  { label: 'Catalog & Listings', href: '/seller/listings', icon: Package, matchPrefix: true },
  { label: 'Inventory', href: '/seller/inventory', icon: Boxes },
  { label: 'Orders', href: '/seller/orders', icon: ShoppingBag, matchPrefix: true },
  { label: 'Fulfillment', href: '/seller/fulfillment', icon: ClipboardCheck },
  { label: 'Promotions', href: '/seller/discounts', icon: Tag },
  { label: 'Analytics', href: '/seller/analytics', icon: BarChart3 },
  { label: 'Earnings', href: '/seller/earnings', icon: IndianRupee },
  { label: 'Settlements', href: '/seller/settlements', icon: Landmark },
  { label: 'Notifications', href: '/seller/notifications', icon: Bell },
  { label: 'Settings', href: '/seller/settings', icon: Settings },
];

const ONBOARDING_ROUTES = ['/seller/onboarding', '/seller/application'];

function getBreadcrumbLabel(pathname: string): string {
  const matched = NAV_ITEMS.find((item) =>
    item.matchPrefix ? pathname.startsWith(item.href) : pathname === item.href,
  );
  if (matched) return matched.label;
  if (pathname.startsWith('/seller/deliveries')) return 'Deliveries';
  if (pathname.startsWith('/seller/profile')) return 'Merchant Profile';
  return 'Seller Hub';
}

export function SellerDashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/seller/dashboard';

  // Onboarding and application status pages have their own dedicated flow
  if (ONBOARDING_ROUTES.some((route) => pathname.startsWith(route))) {
    return <>{children}</>;
  }

  return (
    <AuthGuard requiredRoles={['SELLER']}>
      <AuthorizedSellerShell pathname={pathname}>{children}</AuthorizedSellerShell>
    </AuthGuard>
  );
}

function AuthorizedSellerShell({
  pathname,
  children,
}: {
  pathname: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const [statusData, setStatusData] = useState<SellerStatusOverview | null>(null);
  const [storeName, setStoreName] = useState<string>('My Store');
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadShellContext() {
      try {
        const status = await SellerService.getMyStatus();
        if (!mounted) return;
        setStatusData(status);

        if (status?.status === 'APPROVED_ACTIVE' || status?.status === 'APPROVED') {
          const [storeRes, unreadRes] = await Promise.allSettled([
            SellerService.getMyStore(),
            NotificationsService.getUnreadCount('seller'),
          ]);
          if (!mounted) return;
          if (storeRes.status === 'fulfilled' && storeRes.value) {
            setStoreName(
              String(storeRes.value.storeDisplayName || storeRes.value.businessName || 'My Store'),
            );
          }
          if (unreadRes.status === 'fulfilled') {
            setUnreadCount(unreadRes.value);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadShellContext();
    return () => {
      mounted = false;
    };
  }, [pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-subtle">
        <div className="flex flex-col items-center gap-3">
          <Spinner size="lg" />
          <p className="text-sm font-medium text-ink-muted">Loading Seller Workspace...</p>
        </div>
      </div>
    );
  }

  const sellerStatus = statusData?.status;

  if (!sellerStatus || sellerStatus === 'DRAFT' || sellerStatus === 'PENDING_VERIFICATION' || sellerStatus === 'UNDER_REVIEW' || sellerStatus === 'PENDING') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-subtle px-4">
        <div className="w-full max-w-lg rounded-card border border-border bg-white p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-ink">Seller Onboarding In Progress</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Your seller application is currently{' '}
            <span className="font-semibold text-ink">{sellerStatus || 'NOT STARTED'}</span>.
            Operational dashboard tools are unlocked once your store is approved and active.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/seller/application">
              <Button variant="brand">View Application Status</Button>
            </Link>
            <Link href="/seller/onboarding">
              <Button variant="outline">Resume Onboarding</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (sellerStatus === 'REJECTED') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-subtle px-4">
        <div className="w-full max-w-lg rounded-card border border-red-200 bg-white p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
            <XCircle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-ink">Application Requires Resubmission</h1>
          <p className="mt-2 text-sm text-ink-muted">
            {statusData?.rejectionReason ||
              'Your seller application was rejected. Please review the feedback and resubmit.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/seller/onboarding">
              <Button variant="brand">Update & Resubmit</Button>
            </Link>
            <Link href="/seller/application">
              <Button variant="outline">View Details</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (sellerStatus === 'SUSPENDED' || sellerStatus === 'CLOSED') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-subtle px-4">
        <div className="w-full max-w-lg rounded-card border border-amber-200 bg-white p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-bold text-ink">Store Account {sellerStatus}</h1>
          <p className="mt-2 text-sm text-ink-muted">
            {statusData?.suspensionReason ||
              'Your store is currently restricted from operational activities. Contact marketplace support for assistance.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/seller/application">
              <Button variant="outline">View Status History</Button>
            </Link>
            <Button variant="ghost" onClick={() => logout()}>
              Sign Out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const breadcrumb = getBreadcrumbLabel(pathname);

  return (
    <div className="flex min-h-screen bg-surface-subtle text-ink">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-5">
          <Link href="/seller/dashboard" className="flex items-center gap-2">
            <Logo variant="compact" linkToHome={false} />
          </Link>
          <Badge variant="brand" className="ml-auto text-[10px] font-bold uppercase tracking-wider">
            Seller Hub
          </Badge>
        </div>

        <div className="border-b border-border bg-surface-subtle/70 px-4 py-3">
          <p className="truncate text-xs font-bold uppercase tracking-wider text-ink-muted">
            Active Store
          </p>
          <p className="mt-0.5 truncate text-sm font-bold text-ink">{storeName}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand">
            <span className="h-2 w-2 rounded-full bg-brand-leaf" />
            Approved & Active
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Seller Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matchPrefix
              ? pathname.startsWith(item.href)
              : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors',
                  active
                    ? 'bg-forest text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-cta' : 'text-ink-muted')} />
                <span className="truncate">{item.label}</span>
                {item.href === '/seller/notifications' && unreadCount > 0 && (
                  <span
                    className={cn(
                      'ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold',
                      active ? 'bg-cta text-ink' : 'bg-brand-light text-brand',
                    )}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={() => logout()}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-red-600 transition-colors hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2">
                <Logo variant="compact" linkToHome={false} />
                <Badge variant="brand" className="text-[10px]">
                  Seller
                </Badge>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-2 text-ink-muted hover:bg-surface"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-border bg-surface-subtle px-4 py-3">
              <p className="truncate text-sm font-bold text-ink">{storeName}</p>
              <p className="text-xs font-medium text-brand">Approved & Active</p>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.matchPrefix
                  ? pathname.startsWith(item.href)
                  : pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold',
                      active
                        ? 'bg-forest text-white'
                        : 'text-ink-secondary hover:bg-surface hover:text-ink',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-border p-3">
              <button
                type="button"
                onClick={() => logout()}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-ink-secondary hover:bg-surface lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
              <Link
                href="/seller/dashboard"
                className="hidden font-medium text-ink-muted hover:text-ink sm:inline"
              >
                Seller Dashboard
              </Link>
              <ChevronRight className="hidden h-4 w-4 text-ink-micro sm:inline" />
              <span className="truncate font-bold text-ink">{breadcrumb}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/seller/notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-ink-secondary transition-colors hover:bg-surface"
              aria-label="Seller Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            <Link
              href="/seller/settings"
              className="flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-white">
                {(user?.name || storeName || 'S').charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-[120px] truncate sm:inline">
                {user?.name || storeName}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
