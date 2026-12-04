import React from 'react';
import { SellerDashboardShell } from '@/features/seller/components/seller-dashboard-shell';

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  return <SellerDashboardShell>{children}</SellerDashboardShell>;
}
