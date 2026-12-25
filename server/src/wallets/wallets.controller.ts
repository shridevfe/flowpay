import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import type { Request } from 'express';
import { WalletsService } from './wallets.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser, type CurrentUserPayload } from '../common/current-user.decorator.js';
import { CreateRefundRequestDto } from './dto/create-refund-request.dto.js';

@Controller('wallets')
export class WalletsController {
  private readonly stripe: Stripe | null;

  constructor(
    private readonly walletsService: WalletsService,
    config: ConfigService,
  ) {
    const secretKey = config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = secretKey ? new Stripe(secretKey) : null;
  }

  @Get('user/:userId')
  @UseGuards(JwtAuthGuard)
  findByUserId(@Param('userId') userId: string) {
    return this.walletsService.findByUserId(userId);
  }

  @Get('ledger')
  @UseGuards(JwtAuthGuard)
  findAllLedger(@CurrentUser() user: CurrentUserPayload) {
    if (user.role !== 'Admin') {
      throw new ForbiddenException('Only Admin users can view all ledger entries');
    }
    return this.walletsService.findLedger();
  }

  @Get('ledger/user/:userId')
  @UseGuards(JwtAuthGuard)
  findUserLedger(
    @Param('userId') userId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    if (user.role !== 'Admin' && user.sub !== userId) {
      throw new ForbiddenException('You can only view your own ledger');
    }
    return this.walletsService.findLedger(userId);
  }

  @Get('refund/candidates')
  @UseGuards(JwtAuthGuard)
  findRefundCandidates(@CurrentUser() user: CurrentUserPayload) {
    return this.walletsService.findRefundCandidates(user.sub);
  }

  @Post('refund/request')
  @UseGuards(JwtAuthGuard)
  createRefundRequest(
    @Body() dto: CreateRefundRequestDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.walletsService.createRefundRequest(user.sub, dto);
  }

  @Get('refund/user')
  @UseGuards(JwtAuthGuard)
  findUserRefundRequests(@CurrentUser() user: CurrentUserPayload) {
    return this.walletsService.findUserRefundRequests(user.sub);
  }

  @Get('refund/admin')
  @UseGuards(JwtAuthGuard)
  findAdminRefundRequests(@CurrentUser() user: CurrentUserPayload) {
    if (user.role !== 'Admin') {
      throw new ForbiddenException('Only Admin users can view refund requests');
    }
    return this.walletsService.findRefundRequests();
  }

  @Post('refund/:refundId/approve')
  @UseGuards(JwtAuthGuard)
  approveRefund(
    @Param('refundId') refundId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    if (user.role !== 'Admin') {
      throw new ForbiddenException('Only Admin users can approve refunds');
    }
    return this.walletsService.approveRefund(refundId);
  }

  @Post('refund/:refundId/reject')
  @UseGuards(JwtAuthGuard)
  rejectRefund(
    @Param('refundId') refundId: string,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    if (user.role !== 'Admin') {
      throw new ForbiddenException('Only Admin users can reject refunds');
    }
    return this.walletsService.rejectRefund(refundId);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  async createCheckout(
    @Body() body: { userId: string; walletId: string; amount: number },
  ) {
    if (!body.userId || !body.walletId || !Number.isFinite(body.amount) || body.amount < 50) {
      throw new BadRequestException('Valid userId, walletId, and a minimum amount of ₹50 are required');
    }

    if (!this.stripe) {
      throw new BadRequestException('Stripe secret key is not configured');
    }

    const session = await this.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'inr',
          unit_amount: Math.round(body.amount * 100),
          product_data: { name: 'FlowPay wallet balance' },
        },
      }],
      metadata: {
        userId: body.userId,
        walletId: body.walletId,
        amount: body.amount.toFixed(2),
      },
      success_url: `${process.env.CLIENT_URL ?? 'http://localhost:5173'}`,
      cancel_url: `${process.env.CLIENT_URL ?? 'http://localhost:5173'}`,
    });

    return { checkoutUrl: session.url };
  }

  @Post('transfer')
  @UseGuards(JwtAuthGuard)
  async transfer(
    @Body() body: {
      recipientEmail: string;
      amount: number;
    },
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.walletsService.executeDirectTransfer(
      user.sub,
      body.recipientEmail,
      body.amount,
    );
  }

  @Post('webhook')
  async handleWebhook(
    @Req() request: Request,
    @Headers('stripe-signature') signature: string,
  ) {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!this.stripe) {
      throw new BadRequestException('Stripe secret key is not configured');
    }
    if (!webhookSecret) {
      throw new BadRequestException('Stripe webhook secret is not configured');
    }

    const event = this.stripe.webhooks.constructEvent(
      request.body,
      signature,
      webhookSecret,
    );

  if (
  event.type === 'checkout.session.completed' ||
  event.type === 'checkout.session.async_payment_succeeded'
) {
      const session = event.data.object;
      if (session.payment_status !== 'paid' || typeof session.payment_intent !== 'string') {
        return { received: true };
      }

      const paymentIntent = await this.stripe.paymentIntents.retrieve(session.payment_intent);
      if (paymentIntent.status !== 'succeeded') {
        return { received: true };
      }

      if (session.metadata?.transfer === 'true') {
        const senderUserId = session.metadata.senderUserId;
        const senderWalletId = session.metadata.senderWalletId;
        const recipientUserId = session.metadata.recipientUserId;
        const recipientWalletId = session.metadata.recipientWalletId;
        const amount = Number(session.metadata.amount);

        if (
          !senderUserId ||
          !senderWalletId ||
          !recipientUserId ||
          !recipientWalletId ||
          !Number.isFinite(amount)
        ) {
          throw new BadRequestException('Invalid Stripe transfer metadata');
        }

        await this.walletsService.executeVerifiedTransfer(
          paymentIntent.id,
          senderUserId,
          senderWalletId,
          recipientUserId,
          recipientWalletId,
          amount,
        );

        return { received: true };
      }

      const userId = session.metadata?.userId;
      const walletId = session.metadata?.walletId;
      const amount = Number(session.metadata?.amount);

      if (!userId || !walletId || !Number.isFinite(amount)) {
        throw new BadRequestException('Invalid Stripe checkout metadata');
      }

      await this.walletsService.creditVerifiedPayment(
        paymentIntent.id,
        userId,
        walletId,
        amount,
      );
    }

    return { received: true };
  }
}
