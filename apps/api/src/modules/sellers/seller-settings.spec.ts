import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { BankAccountType } from '@marvels-basket/shared';
import { SellerStatus } from '@prisma/client';
import { SellersService } from './sellers.service';

describe('SellersService - Operational Store & Bank Settings', () => {
  let service: SellersService;
  let prisma: any;
  let cloudinary: any;
  let emailService: any;

  beforeEach(() => {
    prisma = {
      seller: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      sellerProfile: {
        update: jest.fn(),
      },
      sellerBusinessHours: {
        upsert: jest.fn(),
      },
      auditLog: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb) => cb(prisma)),
    };
    cloudinary = {
      uploadImage: jest.fn(),
    };
    emailService = {};
    service = new SellersService(prisma, cloudinary, emailService);
  });

  it('blocks suspended sellers from updating store settings', async () => {
    prisma.seller.findUnique.mockResolvedValue({
      id: 'seller-1',
      status: SellerStatus.SUSPENDED,
      profile: {},
    });

    await expect(
      service.updateStore('user-1', { storeDisplayName: 'Hack Store' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('validates business hours openingTime < closingTime', async () => {
    prisma.seller.findUnique.mockResolvedValue({
      id: 'seller-1',
      status: SellerStatus.APPROVED_ACTIVE,
    });

    await expect(
      service.updateBusinessHours('user-1', {
        hours: [{ dayOfWeek: 1, openingTime: '22:00', closingTime: '08:00', isClosed: false }],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns masked bank details without exposing encrypted account number', async () => {
    prisma.seller.findUnique.mockResolvedValue({
      id: 'seller-1',
      status: SellerStatus.APPROVED_ACTIVE,
      bankAccountHolderName: 'Aarav Sharma',
      bankAccountNumberMasked: '••••4321',
      bankIfscCode: 'HDFC0001234',
      bankName: 'HDFC Bank',
      bankAccountType: BankAccountType.CURRENT,
      upiId: 'store@hdfcbank',
    });
    prisma.auditLog.findFirst.mockResolvedValue(null);

    const res = await service.getBankDetails('user-1');
    expect(res.bankAccountNumberMasked).toBe('••••4321');
    expect((res as any).bankAccountNumberEncrypted).toBeUndefined();
  });

  it('logs bank update request via AuditLog without auto-overwriting verified bank details', async () => {
    prisma.seller.findUnique.mockResolvedValue({
      id: 'seller-1',
      status: SellerStatus.APPROVED_ACTIVE,
    });
    prisma.auditLog.create.mockResolvedValue({ id: 'log-1' });

    const res = await service.requestBankUpdate('user-1', {
      bankAccountHolderName: 'Aarav Sharma',
      bankAccountNumber: '123456789012',
      bankIfscCode: 'ICIC0001234',
      bankName: 'ICICI Bank',
      bankAccountType: BankAccountType.CURRENT,
    });

    expect(res.submitted).toBe(true);
    expect(res.requestedAccountMasked).toBe('••••9012');
    expect(prisma.seller.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });
});
