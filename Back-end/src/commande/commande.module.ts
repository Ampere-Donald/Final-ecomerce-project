import { Module } from '@nestjs/common';
import { CommandeService } from './commande.service';
import { CommandeController } from './commande.controller';
import { AuthModule } from 'src/auth/auth.module';
import { GuestOrderController } from './guest-order.controller';
import { GuestOrderService } from './guest-order.service';
import { GuestLinkController } from './guest-link.controller';
import { GuestLinkService } from './guest-link.service';
import { GuestActionController } from './guest-action.controller';
import { GuestActionService } from './guest-action.service';
import { GuestChallengeMaintenanceService } from './guest-challenge-maintenance.service';

import { CheckoutController } from '../online/checkout.controller';
import { CheckoutService } from '../online/checkout.service';

@Module({
  imports: [AuthModule],
  controllers: [
    CheckoutController,
    CommandeController,
    GuestOrderController,
    GuestLinkController,
    GuestActionController,
  ],
  providers: [
    CheckoutService,
    CommandeService,
    GuestOrderService,
    GuestLinkService,
    GuestActionService,
    GuestChallengeMaintenanceService,
  ],
  exports: [CommandeService],
})
export class CommandeModule {}
