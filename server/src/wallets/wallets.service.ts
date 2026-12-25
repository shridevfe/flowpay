import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Wallet } from './entity/wallet.entity.js';
import { WalletPayment } from './entity/payment.entity.js';
import { User } from '../users/user.entity.js';
import { WalletLedger } from './entity/wallet-ledger.entity.js';
import { RefundRequest } from './entity/refund-request.entity.js';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto.js';

@Injectable()
export class WalletsService {
  constructor(
    @InjectRepository(Wallet)
    private readonly walletsRepository: Repository<Wallet>,
    @InjectRepository(WalletPayment)
    private readonly paymentsRepository: Repository<WalletPayment>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(WalletLedger)
    private readonly ledgerRepository: Repository<WalletLedger>,
    @InjectRepository(RefundRequest)
    private readonly refundRepository: Repository<RefundRequest>,
    private readonly dataSource: DataSource,
  ) {}

  createForUser(userId: string): Promise<Wallet> {
    const wallet = this.walletsRepository.create({
      userId,
      balance: '0.00',
      currency: 'INR',
      status: 'active',
    });

    return this.walletsRepository.save(wallet);
  }

  async findByUserId(userId: string): Promise<Wallet> {
    const wallet = await this.walletsRepository.findOne({
      where: { userId },
    });

    if (!wallet) {
      throw new NotFoundException('Wallet not found');
    }

    return wallet;
  }

  async findRecipientByEmail(email: string): Promise<User> {
    const recipient = await this.usersRepository.findOne({
      where: { email: email.trim().toLowerCase() },
    });

    if (!recipient) {
      throw new NotFoundException('Recipient account not found');
    }

    return recipient;
  }

  async validateTransfer(
    senderUserId: string,
    senderWalletId: string,
    recipientEmail: string,
    amount: number,
  ): Promise<{ recipientUserId: string; recipientWalletId: string }> {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Enter a valid transfer amount');
    }

    const recipient = await this.findRecipientByEmail(recipientEmail);
    if (recipient.id === senderUserId) {
      throw new BadRequestException('Cannot transfer money to the same account');
    }

    const recipientWallet = await this.walletsRepository.findOne({
      where: { userId: recipient.id },
    });
    if (!recipientWallet) {
      throw new NotFoundException('Recipient wallet not found');
    }

    const senderWallet = await this.walletsRepository.findOne({
      where: { id: senderWalletId, userId: senderUserId },
    });
    if (!senderWallet) {
      throw new NotFoundException('Sender wallet not found');
    }

    if (Number(senderWallet.balance) < amount) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    return {
      recipientUserId: recipient.id,
      recipientWalletId: recipientWallet.id,
    };
  }

  async executeVerifiedTransfer(
    stripePaymentId: string,
    senderUserId: string,
    senderWalletId: string,
    recipientUserId: string,
    recipientWalletId: string,
    amountInr: number,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const existingEntry = await manager.getRepository(WalletLedger).findOne({
        where: {
          referenceType: 'transfer',
          referenceId: stripePaymentId,
        },
      });
      if (existingEntry) {
        return;
      }

      const senderWallet = await manager.getRepository(Wallet).findOne({
        where: { id: senderWalletId, userId: senderUserId },
        lock: { mode: 'pessimistic_write' },
      });
      const recipientWallet = await manager.getRepository(Wallet).findOne({
        where: { id: recipientWalletId, userId: recipientUserId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!senderWallet || !recipientWallet) {
        throw new NotFoundException('Wallet not found');
      }
      if (Number(senderWallet.balance) < amountInr) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const senderBalanceBefore = Number(senderWallet.balance).toFixed(2);
      const recipientBalanceBefore = Number(recipientWallet.balance).toFixed(2);

      senderWallet.balance = (
        Number(senderWallet.balance) - amountInr
      ).toFixed(2);
      recipientWallet.balance = (
        Number(recipientWallet.balance) + amountInr
      ).toFixed(2);

      await manager.getRepository(Wallet).save([senderWallet, recipientWallet]);
      await manager.getRepository(WalletLedger).save([
        {
          walletId: senderWalletId,
          userId: senderUserId,
          entryType: 'debit',
          amount: amountInr.toFixed(2),
          balanceBefore: senderBalanceBefore,
          balanceAfter: senderWallet.balance,
          currency: 'INR',
          referenceType: 'transfer',
          referenceId: stripePaymentId,
        },
        {
          walletId: recipientWalletId,
          userId: recipientUserId,
          entryType: 'credit',
          amount: amountInr.toFixed(2),
          balanceBefore: recipientBalanceBefore,
          balanceAfter: recipientWallet.balance,
          currency: 'INR',
          referenceType: 'transfer',
          referenceId: stripePaymentId,
        },
      ]);
    });
  }

  async executeDirectTransfer(
    senderUserId: string,
    recipientEmail: string,
    amountInr: number,
  ) {
    const senderWalletByUser = await this.walletsRepository.findOne({
      where: { userId: senderUserId },
    });
    if (!senderWalletByUser) {
      throw new NotFoundException('Sender wallet not found');
    }
    const senderWalletId = senderWalletByUser.id;

    const recipient = await this.validateTransfer(
      senderUserId,
      senderWalletId,
      recipientEmail,
      amountInr,
    );

    return this.dataSource.transaction(async (manager) => {
      const senderWallet = await manager.getRepository(Wallet).findOne({
        where: { id: senderWalletId, userId: senderUserId },
        lock: { mode: 'pessimistic_write' },
      });
      const recipientWallet = await manager.getRepository(Wallet).findOne({
        where: { id: recipient.recipientWalletId, userId: recipient.recipientUserId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!senderWallet || !recipientWallet) {
        throw new NotFoundException('Wallet not found');
      }
      if (Number(senderWallet.balance) < amountInr) {
        throw new BadRequestException('Insufficient wallet balance');
      }

      const senderBalanceBefore = Number(senderWallet.balance).toFixed(2);
      const recipientBalanceBefore = Number(recipientWallet.balance).toFixed(2);
      const referenceId = crypto.randomUUID();

      senderWallet.balance = (Number(senderWallet.balance) - amountInr).toFixed(2);
      recipientWallet.balance = (Number(recipientWallet.balance) + amountInr).toFixed(2);
      await manager.getRepository(Wallet).save([senderWallet, recipientWallet]);

      await manager.getRepository(WalletLedger).save([
        {
          walletId: senderWalletId,
          userId: senderUserId,
          entryType: 'debit',
          amount: amountInr.toFixed(2),
          balanceBefore: senderBalanceBefore,
          balanceAfter: senderWallet.balance,
          currency: 'INR',
          referenceType: 'transfer',
          referenceId,
        },
        {
          walletId: recipient.recipientWalletId,
          userId: recipient.recipientUserId,
          entryType: 'credit',
          amount: amountInr.toFixed(2),
          balanceBefore: recipientBalanceBefore,
          balanceAfter: recipientWallet.balance,
          currency: 'INR',
          referenceType: 'transfer',
          referenceId,
        },
      ]);

      return {
        referenceId,
        senderBalance: senderWallet.balance,
        recipientBalance: recipientWallet.balance,
      };
    });
  }

  async findLedger(userId?: string) {
    const entries = await this.ledgerRepository.find({
      where: userId ? { userId } : undefined,
      order: { createdAt: 'DESC' },
    });

    if (!entries.length) return entries;

    const transferIds = entries
      .filter((entry) => entry.referenceType === 'transfer')
      .map((entry) => entry.referenceId);
    const refundIds = entries
      .filter((entry) => entry.referenceType === 'refund')
      .map((entry) => entry.referenceId);

    const pairedEntries = await this.ledgerRepository.find({
      where: [
        ...(transferIds.length
          ? [{ referenceType: 'transfer' as const, referenceId: In(transferIds) }]
          : []),
        ...(refundIds.length
          ? [{ referenceType: 'refund' as const, referenceId: In(refundIds) }]
          : []),
      ],
    });

    const counterpartUserIds = [
      ...new Set(pairedEntries.map((entry) => entry.userId)),
    ];
    const users = counterpartUserIds.length
      ? await this.usersRepository.findBy({ id: In(counterpartUserIds) })
      : [];
    const names = new Map(users.map((user) => [user.id, user.name]));

    return entries.map((entry) => {
      const counterpart = pairedEntries.find(
        (candidate) =>
          candidate.referenceType === entry.referenceType &&
          candidate.referenceId === entry.referenceId &&
          candidate.userId !== entry.userId,
      );

      return {
        ...entry,
        counterpartUserId: counterpart?.userId ?? null,
        counterpartName: counterpart
          ? names.get(counterpart.userId) ?? null
          : null,
      };
    });
  }

  async findRefundCandidates(requesterUserId: string) {
    const entries = await this.ledgerRepository.find({
      where: {
        userId: requesterUserId,
        entryType: 'debit',
        referenceType: 'transfer',
      },
      order: { createdAt: 'DESC' },
    });

    const referenceIds = entries.map((entry) => entry.referenceId);
    const counterpartEntries = referenceIds.length
      ? await this.ledgerRepository.find({
          where: {
            referenceType: 'transfer',
            referenceId: In(referenceIds),
          },
        })
      : [];
    const counterpartUserIds = [...new Set(counterpartEntries.map((entry) => entry.userId))];
    const users = counterpartUserIds.length
      ? await this.usersRepository.findBy({ id: In(counterpartUserIds) })
      : [];
    const names = new Map(users.map((user) => [user.id, user.name]));

    return entries.map((entry) => {
      const counterpart = counterpartEntries.find(
        (candidate) =>
          candidate.referenceId === entry.referenceId &&
          candidate.userId !== entry.userId,
      );
      return {
        ...entry,
        counterpartUserId: counterpart?.userId ?? null,
        counterpartName: counterpart ? names.get(counterpart.userId) ?? null : null,
      };
    });
  }

  async createRefundRequest(
    requesterUserId: string,
    dto: CreateRefundRequestDto,
  ): Promise<RefundRequest> {
    const transferEntries = await this.ledgerRepository.find({
      where: {
        referenceType: 'transfer',
        referenceId: dto.transferReferenceId,
      },
    });

    const requesterEntry = transferEntries.find(
      (entry) => entry.userId === requesterUserId && entry.entryType === 'debit',
    );
    const recipientEntry = transferEntries.find(
      (entry) => entry.userId !== requesterUserId && entry.entryType === 'credit',
    );

    if (!requesterEntry || !recipientEntry) {
      throw new BadRequestException('Original transfer not found');
    }
    if (Number(requesterEntry.amount) < dto.amount) {
      throw new BadRequestException('Refund amount exceeds transferred amount');
    }

    const existing = await this.refundRepository.findOne({
      where: {
        requesterUserId,
        transferReferenceId: dto.transferReferenceId,
        status: 'pending',
      },
    });
    if (existing) {
      throw new BadRequestException('A pending refund request already exists');
    }

    const request = this.refundRepository.create({
      requesterUserId,
      recipientUserId: recipientEntry.userId,
      transferReferenceId: dto.transferReferenceId,
      amount: dto.amount.toFixed(2),
      reason: dto.reason,
      customReason: dto.reason === 'Other' ? dto.customReason ?? null : null,
      status: 'pending',
    });

    return this.refundRepository.save(request);
  }

  async findRefundRequests(status?: 'pending' | 'approved' | 'rejected') {
    return this.refundRepository.find({
      where: status ? { status } : undefined,
      order: { createdAt: 'DESC' },
    });
  }

  async findUserRefundRequests(userId: string) {
    return this.refundRepository.find({
      where: { requesterUserId: userId },
      order: { createdAt: 'DESC' },
    });
  }

  async approveRefund(refundId: string): Promise<RefundRequest> {
    return this.dataSource.transaction(async (manager) => {
      const refund = await manager.getRepository(RefundRequest).findOne({
        where: { id: refundId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!refund) throw new NotFoundException('Refund request not found');
      if (refund.status !== 'pending') {
        throw new BadRequestException('Refund request is already reviewed');
      }

      const requesterWallet = await manager.getRepository(Wallet).findOne({
        where: { userId: refund.requesterUserId },
        lock: { mode: 'pessimistic_write' },
      });
      const recipientWallet = await manager.getRepository(Wallet).findOne({
        where: { userId: refund.recipientUserId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!requesterWallet || !recipientWallet) {
        throw new NotFoundException('Wallet not found');
      }

      const amount = Number(refund.amount);
      if (Number(recipientWallet.balance) < amount) {
        throw new BadRequestException('Recipient wallet has insufficient balance');
      }

      const requesterBefore = Number(requesterWallet.balance).toFixed(2);
      const recipientBefore = Number(recipientWallet.balance).toFixed(2);

      requesterWallet.balance = (Number(requesterWallet.balance) + amount).toFixed(2);
      recipientWallet.balance = (Number(recipientWallet.balance) - amount).toFixed(2);
      await manager.getRepository(Wallet).save([requesterWallet, recipientWallet]);

      await manager.getRepository(WalletLedger).save([
        {
          walletId: requesterWallet.id,
          userId: requesterWallet.userId,
          entryType: 'credit',
          amount: amount.toFixed(2),
          balanceBefore: requesterBefore,
          balanceAfter: requesterWallet.balance,
          currency: 'INR',
          referenceType: 'refund',
          referenceId: refund.id,
        },
        {
          walletId: recipientWallet.id,
          userId: recipientWallet.userId,
          entryType: 'debit',
          amount: amount.toFixed(2),
          balanceBefore: recipientBefore,
          balanceAfter: recipientWallet.balance,
          currency: 'INR',
          referenceType: 'refund',
          referenceId: refund.id,
        },
      ]);

      refund.status = 'approved';
      return manager.getRepository(RefundRequest).save(refund);
    });
  }

  async rejectRefund(refundId: string): Promise<RefundRequest> {
    const refund = await this.refundRepository.findOne({ where: { id: refundId } });
    if (!refund) throw new NotFoundException('Refund request not found');
    if (refund.status !== 'pending') {
      throw new BadRequestException('Refund request is already reviewed');
    }
    refund.status = 'rejected';
    return this.refundRepository.save(refund);
  }

  async creditVerifiedPayment(
    stripePaymentId: string,
    userId: string,
    walletId: string,
    amountInr: number,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const existingPayment = await manager.getRepository(WalletPayment).findOne({
        where: { stripePaymentId },
      });

      if (existingPayment) {
        return;
      }

      const wallet = await manager.getRepository(Wallet).findOne({
        where: { id: walletId, userId },
      });

      if (!wallet) {
        throw new NotFoundException('Wallet not found');
      }

      const balanceBefore = Number(wallet.balance).toFixed(2);
      wallet.balance = (
        Number(wallet.balance) + amountInr
      ).toFixed(2);
      await manager.getRepository(Wallet).save(wallet);

      await manager.getRepository(WalletPayment).save({
        walletId,
        userId,
        stripePaymentId,
        amount: amountInr.toFixed(2),
        currency: 'INR',
        status: 'succeeded',
      });
      await manager.getRepository(WalletLedger).save({
        walletId,
        userId,
        entryType: 'credit',
        amount: amountInr.toFixed(2),
        balanceBefore,
        balanceAfter: wallet.balance,
        currency: 'INR',
        referenceType: 'deposit',
        referenceId: stripePaymentId,
      });
    });
  }
}
