import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from '../admin-auth/admin-auth.guard';
import { RolesGuard } from '../admin-auth/roles.guard';
import { Roles } from '../admin-auth/roles.decorator';
import {
  CompleteProductPricingDto,
  MissingPricingQueryDto,
  ProductPurchaseCostsQueryDto,
} from './dto/complete-product-pricing.dto';
import {
  ProductPricingService,
  PRICING_STAFF_ROLES,
} from './product-pricing.service';

@Controller('catalogue-pricing')
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles(...PRICING_STAFF_ROLES)
export class ProductPricingController {
  constructor(private readonly pricing: ProductPricingService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query() query: MissingPricingQueryDto, @Request() req: { user: { role: string } }) {
    return this.pricing.list(query, req.user.role);
  }

  @Get('purchase-costs')
  @Header('Cache-Control', 'private, no-store')
  @Roles('ADMIN', 'SUPER_ADMIN')
  purchaseCosts(@Query() query: ProductPurchaseCostsQueryDto, @Request() req: { user: { role: string } }) {
    return this.pricing.purchaseCosts(query.ids, req.user.role);
  }

  @Patch(':id')
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CompleteProductPricingDto,
    @Request() req: any,
  ) {
    return this.pricing.complete(id, input, req.user);
  }
}
