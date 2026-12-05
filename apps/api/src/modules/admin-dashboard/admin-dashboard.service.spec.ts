import { ForbiddenException } from '@nestjs/common';
import { OrderStatus, UserRoleType, UserStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { AdminDashboardService } from './admin-dashboard.service';

describe('AdminDashboardService', () => {
  let service: AdminDashboardService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      user: {
        count: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      seller: {
        count: jest.fn(),
      },
      product: {
        count: jest.fn(),
      },
      sellerProduct: {
        count: jest.fn(),
      },
      order: {
        count: jest.fn(),
        findMany: jest.fn(),
      },
      payment: {
        count: jest.fn(),
        aggregate: jest.fn(),
        findMany: jest.fn(),
      },
      refund: {
        count: jest.fn(),
        aggregate: jest.fn(),
      },
      reviewReport: {
        count: jest.fn(),
      },
      commissionRecord: {
        aggregate: jest.fn(),
      },
      settlement: {
        aggregate: jest.fn(),
      },
      session: {
        updateMany: jest.fn(),
      },
      auditLog: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      adminActivityLog: {
        create: jest.fn(),
      },
      platformSetting: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        upsert: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };
    service = new AdminDashboardService(prisma);
  });

  describe('getOverview', () => {
    it('aggregates marketplace KPIs and excludes cancelled orders from gross order value', async () => {
      prisma.user.count.mockResolvedValueOnce(100).mockResolvedValueOnce(95);
      prisma.seller.count
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(15)
        .mockResolvedValueOnce(3)
        .mockResolvedValueOnce(1);
      prisma.product.count.mockResolvedValueOnce(500).mockResolvedValueOnce(10);
      prisma.sellerProduct.count.mockResolvedValue(420);
      prisma.order.count
        .mockResolvedValueOnce(12)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(40)
        .mockResolvedValueOnce(2);
      prisma.payment.count.mockResolvedValueOnce(45).mockResolvedValueOnce(1);
      prisma.refund.count.mockResolvedValue(2);
      prisma.reviewReport.count.mockResolvedValue(3);

      const now = new Date();
      prisma.order.findMany
        .mockResolvedValueOnce([
          { status: OrderStatus.DELIVERED, totalAmount: new Decimal(1000), createdAt: now },
          { status: OrderStatus.CANCELLED, totalAmount: new Decimal(500), createdAt: now },
        ])
        .mockResolvedValueOnce([]);
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: new Decimal(1000) } });
      prisma.refund.aggregate.mockResolvedValue({ _sum: { amount: new Decimal(100) } });
      prisma.payment.findMany.mockResolvedValue([]);
      prisma.auditLog.findMany.mockResolvedValue([]);

      const res = await service.getOverview({ range: '7d' as any });
      expect(res.metrics.periodGrossOrderValue).toBe(1000);
      expect(res.metrics.periodCollectedPayments).toBe(1000);
      expect(res.metrics.periodRefundsTotal).toBe(100);
      expect(res.metrics.pendingSellers).toBe(3);
      expect(res.metrics.reportedReviewsCount).toBe(3);
    });
  });

  describe('exportOrdersCsv', () => {
    it('escapes formula injection and omits customer PII', async () => {
      prisma.order.findMany.mockResolvedValue([
        {
          orderNumber: '=2+2',
          storeNameSnapshot: 'Fresh Mart',
          status: OrderStatus.DELIVERED,
          paymentMethod: 'COD',
          paymentStatus: 'SUCCESS',
          subtotal: new Decimal(200),
          discountAmount: new Decimal(0),
          deliveryFee: new Decimal(20),
          totalAmount: new Decimal(220),
          createdAt: new Date('2026-12-01T10:00:00Z'),
        },
      ]);

      const csv = await service.exportOrdersCsv({ range: '7d' as any });
      expect(csv).toContain("'=2+2");
      expect(csv).not.toContain('email');
      expect(csv).toContain('220.00');
    });
  });

  describe('Customer Management safeguards', () => {
    it('masks phone numbers in listCustomers', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          name: 'Priya',
          email: 'priya@example.com',
          phone: '+919876543210',
          status: UserStatus.ACTIVE,
          lastLoginAt: null,
          createdAt: new Date(),
          _count: { orders: 4 },
        },
      ]);
      prisma.user.count.mockResolvedValue(1);

      const res = await service.listCustomers({ page: 1, limit: 20 });
      expect(res.items[0].phoneMasked).toBe('•••••••••3210');
      expect((res.items[0] as any).phone).toBeUndefined();
    });

    it('prevents self-lockout and blocks suspending admin accounts', async () => {
      await expect(
        service.suspendCustomer('admin-1', 'admin-1', { reason: 'Testing self lockout' }),
      ).rejects.toThrow(ForbiddenException);

      prisma.user.findUnique.mockResolvedValue({
        id: 'admin-2',
        status: UserStatus.ACTIVE,
        userRoles: [{ role: { roleType: UserRoleType.SUPER_ADMIN } }],
      });
      await expect(
        service.suspendCustomer('admin-2', 'admin-1', { reason: 'Try suspend super admin' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('suspends customer, revokes sessions, and writes AuditLog + AdminActivityLog', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'cust-1',
        email: 'cust@example.com',
        status: UserStatus.ACTIVE,
        userRoles: [{ role: { roleType: UserRoleType.CUSTOMER } }],
      });
      prisma.user.update.mockResolvedValue({
        id: 'cust-1',
        name: 'Cust',
        email: 'cust@example.com',
        status: UserStatus.SUSPENDED,
      });

      const res = await service.suspendCustomer('cust-1', 'admin-1', {
        reason: 'Repeated COD abuse',
      });
      expect(res.status).toBe(UserStatus.SUSPENDED);
      expect(prisma.session.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'cust-1', revokedAt: null } }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalled();
      expect(prisma.adminActivityLog.create).toHaveBeenCalled();
    });
  });

  describe('Audit Logs & Platform Settings', () => {
    it('redacts sensitive metadata fields in audit logs', async () => {
      prisma.auditLog.findMany.mockResolvedValue([
        {
          id: 'aud-1',
          action: 'USER_UPDATED',
          entityType: 'User',
          entityId: 'u1',
          oldValues: { passwordHash: 'hash123', name: 'A' },
          newValues: { accessToken: 'tok_xyz', name: 'B' },
          createdAt: new Date(),
          actor: { id: 'a1', name: 'Admin', email: 'admin@mb.com' },
        },
      ]);
      prisma.auditLog.count.mockResolvedValue(1);

      const res = await service.listAuditLogs({ page: 1, limit: 20 });
      expect((res.items[0].oldValues as any).passwordHash).toBe('[REDACTED]');
      expect((res.items[0].newValues as any).accessToken).toBe('[REDACTED]');
      expect((res.items[0].newValues as any).name).toBe('B');
    });

    it('rejects secret/credential keys in updatePlatformSetting', async () => {
      await expect(
        service.updatePlatformSetting('razorpay_key_secret', 'admin-1', {
          value: 'abc',
          reason: 'Should be blocked',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('updates non-secret setting with transactional audit log', async () => {
      prisma.platformSetting.findUnique.mockResolvedValue({ key: 'min_order_value', value: 149 });
      prisma.platformSetting.upsert.mockResolvedValue({
        id: 'set-1',
        key: 'min_order_value',
        value: 199,
      });

      const res = await service.updatePlatformSetting('min_order_value', 'admin-1', {
        value: 199,
        reason: 'Updated MOV threshold per commercial sign-off',
      });
      expect(res.value).toBe(199);
      expect(prisma.auditLog.create).toHaveBeenCalled();
      expect(prisma.adminActivityLog.create).toHaveBeenCalled();
    });
  });
});
