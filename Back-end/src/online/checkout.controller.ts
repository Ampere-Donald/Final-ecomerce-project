import {
  Controller,
  Post,
  Get,
  Header,
  Body,
  HttpCode,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { OptionalClientAuthGuard } from '../auth/optional-client-auth.guard';
import { CheckoutService } from './checkout.service';
import { AccessDto, PayDto, DeliveryQuoteDto, RetryDto } from './checkout.dto';

@Controller('online')
export class CheckoutController {
  constructor(private checkout: CheckoutService) {}
  @Get('options')
  @Header('Cache-Control', 'private, no-store')
  options() {
    return this.checkout.options();
  }

  @Post('quote')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 15 } })
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(OptionalClientAuthGuard)
  quote(@Body() dto: DeliveryQuoteDto, @Request() req: any) {
    return this.checkout.quote(dto, req.user?.id);
  }

  @Post('pay')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(OptionalClientAuthGuard)
  pay(@Body() dto: PayDto, @Request() req: any) {
    return this.checkout.start(dto, req.user?.id);
  }

  @Post('status')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(OptionalClientAuthGuard)
  status(@Body() dto: AccessDto, @Request() req: any) {
    return this.checkout.status(dto, req.user?.id);
  }

  @Post('retry')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60000, limit: 4 } })
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(OptionalClientAuthGuard)
  retry(@Body() dto: RetryDto, @Request() req: any) {
    return this.checkout.retry(dto, req.user?.id);
  }

  // A notification cannot establish payment. It only advances a scheduled check.
  @Post('orange/notify')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  async notify(@Body() body: unknown) {
    const value = body as {
      payToken?: unknown;
      data?: { payToken?: unknown };
    } | null;
    await this.checkout.wake(value?.data?.payToken ?? value?.payToken);
    return { accepted: true };
  }
}
