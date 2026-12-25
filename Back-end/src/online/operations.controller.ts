import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard } from '../admin-auth/admin-auth.guard';
import { RolesGuard } from '../admin-auth/roles.guard';
import { Roles } from '../admin-auth/roles.decorator';
import { OnlineOperations, type Operation } from './operations';
import { Settings } from './moto';
@Controller('online/admin')
@UseGuards(AdminAuthGuard, RolesGuard)
export class OperationsController {
  constructor(private operations: OnlineOperations) {}
  @Get('orders')
  @Roles('ADMIN', 'SUPER_ADMIN', 'VENDEUR', 'CAISSIER')
  @Header('Cache-Control', 'private, no-store')
  orders(
    @Request() req: any,
    @Query('page') page = '1',
    @Query('search') search = '',
  ) {
    return this.operations.list(req.user, Number(page), search);
  }
  @Post('orders/:id')
  @Roles('ADMIN', 'SUPER_ADMIN', 'VENDEUR', 'CAISSIER')
  @Header('Cache-Control', 'private, no-store')
  change(
    @Request() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: Operation,
  ) {
    return this.operations.change(id, input, req.user);
  }
  @Get('tariff')
  @Roles('ADMIN', 'SUPER_ADMIN')
  @Header('Cache-Control', 'private, no-store')
  tariff() {
    return this.operations.tariff();
  }
  @Post('tariff')
  @Roles('ADMIN', 'SUPER_ADMIN')
  publish(
    @Request() req: any,
    @Body() input: { revision: number; settings: Settings },
  ) {
    return this.operations.publish(req.user, input?.revision, input?.settings);
  }
}
