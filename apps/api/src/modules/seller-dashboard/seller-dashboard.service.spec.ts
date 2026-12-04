import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrderStatus, PaymentMethod, PaymentStatus, SellerProductStatus, SellerStatus, SettlementStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { SellerDashboardService } from './seller-dashboard.service';

describe('SellerDashboardService', () => {
  let service: SellerDashboardService;
  let prisma: any;

  beforeEach(() => {
    prisma = {
      seller: {
        findUnique: jest.fn(),
      },
      order: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      sellerProduct: {
        findMany: jest.fn(),
      },
      settlement: {
        aggregate: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        count: jest.fn(),
      },
      inventoryTransaction: {
        findMany: jest.fn(),
      },
      notification: {
        findMany: jest.fn(),
        count: jest.fn(),
      },
      commissionRecord: {
        aggregate: jest.fn(),
      },
      refund: {
        aggregate: jest.fn(),
      },
      sellerLedgerEntry: {
        groupBy: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    service = new SellerDashboardService(prisma);
  });

  describe('resolveAuthorizedSeller', () => {
    it('rejects users without a seller store (including admins without a store)', async () => {
      prisma.seller.findUnique.mockResolvedValue(null);
      await expect(service.resolveAuthorizedSeller('user-admin-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it.each([
      SellerStatus.DRAFT,
      SellerStatus.PENDING_VERIFICATION,
      SellerStatus.REJECTED,
      SellerStatus.SUSPENDED,
    ])('rejects non-active seller status %s', async (status) => {
      prisma.seller.findUnique.mockResolvedValue({
        id: 'seller-1',
        ownerUserId: 'user-1',
        status,
      });
      await expect(service.resolveAuthorizedSeller('user-1')).rejects.toThrow(ForbiddenException);
    });

    it('returns seller when APPROVED_ACTIVE', async () => {
      const seller = {
        id: 'seller-1',
        ownerUserId: 'user-1',
        businessName: 'Fresh Mart',
        storeDisplayName: 'Fresh Mart',
        storeCategory: 'GROCERY',
        status: SellerStatus.APPROVED_ACTIVE,
        profile: { logoUrl: null, city: 'Bengaluru' },
      };
      prisma.seller.findUnique.mockResolvedValue(seller);
      const res = await service.resolveAuthorizedSeller('user-1');
      expect(res.id).toBe('seller-1');
      expect(prisma.seller.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { ownerUserId: 'user-1' } }),
      );
    });
  });

  describe('getOverview', () => {
    it('computes overview metrics excluding cancelled and unpaid Razorpay orders', async () => {
      prisma.seller.findUnique.mockResolvedValue({
        id: 'seller-1',
        ownerUserId: 'user-1',
        businessName: 'Fresh Mart',
        storeDisplayName: 'Fresh Mart',
        storeCategory: 'GROCERY',
        status: SellerStatus.APPROVED_ACTIVE,
        profile: { logoUrl: null, city: 'Bengaluru' },
      });

      const now = new Date();
      prisma.order.findMany
        .mockResolvedValueOnce([
          {
            id: 'o1',
            status: OrderStatus.DELIVERED,
            paymentMethod: PaymentMethod.COD,
            paymentStatus: PaymentStatus.SUCCESS,
            subtotal: new Decimal(500),
            discountAmount: new Decimal(0),
            totalAmount: new Decimal(520),
            createdAt: now,
            items: [
              {
                productIdSnapshot: 'p1',
                productNameSnapshot: 'Organic Apples',
                variantNameSnapshot: '1 kg',
                quantity: 2,
                totalAmount: new Decimal(500),
              },
            ],
          },
          {
            id: 'o2',
            status: OrderStatus.CANCELLED,
            paymentMethod: PaymentMethod.COD,
            paymentStatus: PaymentStatus.CANCELLED,
            subtotal: new Decimal(300),
            discountAmount: new Decimal(0),
            totalAmount: new Decimal(300),
            createdAt: now,
            items: [],
          },
          {
            id: 'o3',
            status: OrderStatus.PENDING,
            paymentMethod: PaymentMethod.RAZORPAY,
            paymentStatus: PaymentStatus.PENDING,
            subtotal: new Decimal(400),
            discountAmount: new Decimal(0),
            totalAmount: new Decimal(400),
            createdAt: now,
            items: [],
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'o1',
            status: OrderStatus.DELIVERED,
            paymentMethod: PaymentMethod.COD,
            paymentStatus: PaymentStatus.SUCCESS,
            subtotal: new Decimal(500),
            totalAmount: new Decimal(520),
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 'o1',
            orderNumber: 'ORD-001',
            status: OrderStatus.DELIVERED,
            paymentMethod: PaymentMethod.COD,
            paymentStatus: PaymentStatus.SUCCESS,
            totalAmount: new Decimal(520),
            createdAt: now,
            _count: { items: 1 },
          },
        ]);

      prisma.order.count.mockResolvedValue(1);
      prisma.sellerProduct.findMany.mockResolvedValue([
        {
          id: 'sp-1',
          status: SellerProductStatus.ACTIVE,
          sellingPrice: new Decimal(250),
          product: { name: 'Organic Apples' },
          variant: { name: '1 kg', sku: 'APL-1KG' },
          inventory: {
            stockOnHand: 3,
            availableQuantity: 3,
            reservedQuantity: 0,
            lowStockThreshold: 5,
            updatedAt: now,
          },
        },
        {
          id: 'sp-2',
          status: SellerProductStatus.OUT_OF_STOCK,
          sellingPrice: new Decimal(100),
          product: { name: 'Milk' },
          variant: { name: '1 L', sku: 'MLK-1L' },
          inventory: {
            stockOnHand: 0,
            availableQuantity: 0,
            reservedQuantity: 0,
            lowStockThreshold: 5,
            updatedAt: now,
          },
        },
      ]);
      prisma.settlement.aggregate.mockResolvedValue({ _sum: { netAmount: new Decimal(1250) } });
      prisma.settlement.findMany.mockResolvedValue([]);
      prisma.inventoryTransaction.findMany.mockResolvedValue([]);
      prisma.notification.findMany.mockResolvedValue([]);
      prisma.notification.count.mockResolvedValue(2);

      const res = await service.getOverview('user-1', { range: '7d' as any });

      expect(res.metrics.todaySales).toBe(500);
      expect(res.metrics.periodNetSales).toBe(500);
      expect(res.metrics.lowStockCount).toBe(1);
      expect(res.metrics.outOfStockCount).toBe(1);
      expect(res.metrics.pendingSettlementAmount).toBe(1250);
      expect(res.topProducts).toHaveLength(1);
      expect(res.topProducts[0].revenue).toBe(500);
      expect(res.lowStockAlerts).toHaveLength(2);
    });
  });

  describe('exportOrdersCsv', () => {
    it('escapes formula-injection characters and omits customer PII', async () => {
      prisma.seller.findUnique.mockResolvedValue({
        id: 'seller-1',
        ownerUserId: 'user-1',
        businessName: 'Fresh Mart',
        storeDisplayName: 'Fresh Mart',
        storeCategory: 'GROCERY',
        status: SellerStatus.APPROVED_ACTIVE,
        profile: null,
      });

      prisma.order.findMany.mockResolvedValue([
        {
          orderNumber: '=CMD|calc',
          createdAt: new Date('2026-12-01T10:00:00Z'),
          status: OrderStatus.DELIVERED,
          paymentMethod: PaymentMethod.COD,
          paymentStatus: PaymentStatus.SUCCESS,
          subtotal: new Decimal(250),
          discountAmount: new Decimal(0),
          deliveryFee: new Decimal(20),
          totalAmount: new Decimal(270),
          _count: { items: 2 },
        },
      ]);

      const csv = await service.exportOrdersCsv('user-1', { range: '7d' as any });
      expect(csv).toContain("'=CMD|calc");
      expect(csv).not.toContain('customer');
      expect(csv).toContain('270.00');
    });
  });

  describe('getSettlementDetail (IDOR protection)', () => {
    it('throws NotFoundException if settlement belongs to another seller', async () => {
      prisma.seller.findUnique.mockResolvedValue({
        id: 'seller-1',
        ownerUserId: 'user-1',
        businessName: 'Fresh Mart',
        storeDisplayName: 'Fresh Mart',
        storeCategory: 'GROCERY',
        status: SellerStatus.APPROVED_ACTIVE,
        profile: null,
      });
      prisma.settlement.findFirst.mockResolvedValue(null);

      await expect(service.getSettlementDetail('user-1', 'settlement-other')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.settlement.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'settlement-other', sellerId: 'seller-1' },
        }),
      );
    });

    it('returns settlement detail when owned by authenticated seller', async () => {
      prisma.seller.findUnique.mockResolvedValue({
        id: 'seller-1',
        ownerUserId: 'user-1',
        businessName: 'Fresh Mart',
        storeDisplayName: 'Fresh Mart',
        storeCategory: 'GROCERY',
        status: SellerStatus.APPROVED_ACTIVE,
        profile: null,
      });
      prisma.settlement.findFirst.mockResolvedValue({
        id: 'stl-1',
        settlementNumber: 'STL-001',
        grossAmount: new Decimal(1000),
        commissionAmount: new Decimal(100),
        refundDeductions: new Decimal(0),
        otherAdjustments: new Decimal(0),
        netAmount: new Decimal(900),
        status: SettlementStatus.COMPLETED,
        holdReason: null,
        payoutMethod: 'IMPS',
        utrNumber: 'UTR123456',
        periodStart: new Date(),
        periodEnd: new Date(),
        initiatedAt: new Date(),
        completedAt: new Date(),
        createdAt: new Date(),
        items: [],
      });

      const res = await service.getSettlementDetail('user-1', 'stl-1');
      expect(res.netAmount).toBe(900);
      expect(res.utrNumber).toBe('UTR123456');
    });
  });
});
