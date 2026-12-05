import React from 'react';
import { AdminDashboardShell } from '@/features/admin/components/admin-dashboard-shell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminDashboardShell>{children}</AdminDashboardShell>;
}
