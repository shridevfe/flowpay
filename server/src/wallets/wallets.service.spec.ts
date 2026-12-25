import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { WalletsService } from './wallets.service.js';

function createService(walletOverrides: Record<string, unknown> = {}) {
  const walletsRepository = {
    findOne: vi.fn(),
  } as any;
  const usersRepository = {
    findOne: vi.fn(),
  } as any;

  const service = new WalletsService(
    walletsRepository,
    {} as any,
    usersRepository,
    {} as any,
    { findOne: vi.fn() } as any,
    {} as any,
  );

  walletsRepository.findOne.mockResolvedValue(walletOverrides);
  return { service, walletsRepository, usersRepository };
}

describe('WalletsService validateTransfer', () => {
  it('rejects invalid and negative amounts', async () => {
    const { service } = createService();

    await expect(
      service.validateTransfer('sender', 'sender-wallet', 'recipient@test.com', 0),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects sending to the sender account', async () => {
    const { service, usersRepository } = createService();
    usersRepository.findOne.mockResolvedValue({ id: 'sender', email: 'sender@test.com' });

    await expect(
      service.validateTransfer('sender', 'sender-wallet', 'sender@test.com', 100),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects insufficient balance', async () => {
    const walletsRepository = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce({ id: 'recipient-wallet', userId: 'recipient' })
        .mockResolvedValueOnce({ id: 'sender-wallet', userId: 'sender', balance: '50.00' }),
    } as any;
    const usersRepository = {
      findOne: vi.fn().mockResolvedValue({ id: 'recipient', email: 'recipient@test.com' }),
    } as any;
    const service = new WalletsService(
      walletsRepository,
      {} as any,
      usersRepository,
      {} as any,
      { findOne: vi.fn() } as any,
      {} as any,
    );

    await expect(
      service.validateTransfer('sender', 'sender-wallet', 'recipient@test.com', 100),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects duplicate pending refund requests', async () => {
    const ledgerRepository = {
      find: vi
        .fn()
        .mockResolvedValueOnce([
          { userId: 'sender', entryType: 'debit', amount: '500.00', referenceId: 'transfer-1' },
          { userId: 'recipient', entryType: 'credit', amount: '500.00', referenceId: 'transfer-1' },
        ]),
    } as any;
    const refundRepository = {
      findOne: vi.fn().mockResolvedValue({ id: 'existing-refund', status: 'pending' }),
    } as any;
    const service = new WalletsService(
      {} as any,
      {} as any,
      {} as any,
      ledgerRepository,
      refundRepository,
      {} as any,
    );

    await expect(
      service.createRefundRequest('sender', {
        transferReferenceId: 'transfer-1',
        amount: 500,
        reason: 'Duplicate payment',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
