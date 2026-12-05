'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  BarChart3,
  Bell,
  ChevronRight,
  CreditCard,
  FileSearch,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareWarning,
  Package,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuth } from '@/features/auth/context/auth-context';
import { Logo } from '@/components/shared/logo';
import { Badge } from '@/components/ui';
import { cn } from '@/lib/utils/cn';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix?: boolean;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: 'Overview', href: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Customers', href: '/admin/customers', icon: Users, matchPrefix: true },
  { label: 'Sellers & KYC', href: '/admin/sellers', icon: Store, matchPrefix: true },
  { label: 'Products', href: '/admin/products', icon: Package, matchPrefix: true },
  { label: 'Categories', href: '/admin/categories', icon: FolderTree },
  { label: 'Brands', href: '/admin/brands', icon: Award },
  { label: 'Orders', href: '/admin/orders', icon: ShoppingBag, matchPrefix: true },
  { label: 'Deliveries', href: '/admin/deliveries', icon: Truck },
  { label: 'Payments', href: '/admin/payments', icon: CreditCard },
  { label: 'Refunds', href: '/admin/refunds', icon: RotateCcw },
  { label: 'Coupons', href: '/admin/coupons', icon: Tag },
  { label: 'Reviews', href: '/admin/reviews', icon: MessageSquareWarning },
  { label: 'Reports', href: '/admin/reports', icon: BarChart3 },
  { label: 'Audit Logs', href: '/admin/audit-logs', icon: FileSearch },
  { label: 'Notifications', href: '/admin/notifications', icon: Bell },
  { label: 'Settings', href: '/admin/settings', icon: Settings },
];

function getAdminBreadcrumb(pathname: string): string {
  const matched = ADMIN_NAV_ITEMS.find((item) =>
    item.matchPrefix ? pathname.startsWith(item.href) : pathname === item.href,
  );
  return matched?.label || 'Admin Control';
}

export function AdminDashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard requiredRoles={['ADMIN', 'SUPER_ADMIN']}>
      <AuthorizedAdminShell>{children}</AuthorizedAdminShell>
    </AuthGuard>
  );
}

function AuthorizedAdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/admin/dashboard';
  const { user, logout } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isSuperAdmin = user?.roles?.includes('SUPER_ADMIN');
  const breadcrumb = getAdminBreadcrumb(pathname);

  return (
    <div className="flex min-h-screen bg-surface-subtle text-ink">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-white lg:flex">
        <div className="flex h-16 items-center gap-2 border-b border-border px-5">
          <Link href="/admin/dashboard" className="flex items-center gap-2">
            <Logo variant="compact" linkToHome={false} />
          </Link>
          <Badge variant="highlight" className="ml-auto text-[10px] font-bold uppercase">
            Admin
          </Badge>
        </div>

        <div className="border-b border-border bg-surface-subtle/70 px-4 py-3">
          <p className="truncate text-xs font-bold uppercase tracking-wider text-ink-muted">
            Console Identity
          </p>
          <p className="mt-0.5 truncate text-sm font-bold text-ink">{user?.name || 'Administrator'}</p>
          <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-forest">
            <ShieldCheck className="h-3.5 w-3.5 text-brand" />
            {isSuperAdmin ? 'Super Admin' : 'Marketplace Admin'}
          </span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="Admin Navigation">
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.matchPrefix
              ? pathname.startsWith(item.href)
              : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors',
                  active
                    ? 'bg-forest text-white shadow-sm'
                    : 'text-ink-secondary hover:bg-surface hover:text-ink',
                )}
              >
                <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-cta' : 'text-ink-muted')} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <button
            type="button"
            onClick={() => logout()}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold text-red-600 transition-colors hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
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
                <Badge variant="highlight" className="text-[10px]">
                  Admin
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
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
              {ADMIN_NAV_ITEMS.map((item) => {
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
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold',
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
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg p-2 text-ink-secondary hover:bg-surface lg:hidden"
              aria-label="Open admin menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm">
              <Link
                href="/admin/dashboard"
                className="hidden font-medium text-ink-muted hover:text-ink sm:inline"
              >
                Admin Console
              </Link>
              <ChevronRight className="hidden h-4 w-4 text-ink-micro sm:inline" />
              <span className="truncate font-bold text-ink">{breadcrumb}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/admin/notifications"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-white text-ink-secondary transition-colors hover:bg-surface"
              aria-label="Admin Notifications"
            >
              <Bell className="h-4 w-4" />
            </Link>
            <Link
              href="/admin/settings"
              className="flex items-center gap-2 rounded-full border border-border bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-forest text-[11px] font-bold text-white">
                {(user?.name || 'A').charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-[130px] truncate sm:inline">
                {user?.name || 'Admin'}
              </span>
            </Link>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
