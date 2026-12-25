import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallet } from './entity/wallet.entity.js';
import { WalletsService } from './wallets.service.js';
import { WalletsController } from './wallets.controller.js';
import { WalletPayment } from './entity/payment.entity.js';
import { JwtModule } from '@nestjs/jwt';
import { User } from '../users/user.entity.js';
import { WalletLedger } from './entity/wallet-ledger.entity.js';
import { RefundRequest } from './entity/refund-request.entity.js';
import { ConfigModule, ConfigService } from '@nestjs/config';

@Module({
  imports: [
    TypeOrmModule.forFeature([Wallet, WalletPayment, WalletLedger, RefundRequest, User]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [WalletsController],
  providers: [WalletsService],
  exports: [WalletsService],
})
export class WalletsModule {}
