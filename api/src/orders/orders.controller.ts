import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  AdvanceOrderDto,
  CustomerStatusDto,
  HoldOrderDto,
  UnholdOrderDto,
} from './dto/order-actions.dto';
import { OrdersService } from './orders.service';
import { InMemoryRateLimiter } from './rate-limiter';

@Controller('api')
export class OrdersController {
  private readonly customerRateLimiter = new InMemoryRateLimiter(20, 60_000);

  constructor(private readonly ordersService: OrdersService) {}

  @Get('orders')
  listOrders(
    @Query('stage') stage?: string,
    @Query('urgency') urgency?: string,
  ) {
    return this.ordersService.listOrders({ stage, urgency });
  }

  @Get('orders/todays-ten')
  getTodaysTen() {
    return this.ordersService.getTodaysTen();
  }

  @Get('orders/:reference')
  getOrderDetail(@Param('reference') reference: string) {
    return this.ordersService.getOrderDetail(reference);
  }

  @Post('orders/:reference/advance')
  @HttpCode(HttpStatus.OK)
  advanceOrder(
    @Param('reference') reference: string,
    @Body() dto: AdvanceOrderDto,
  ) {
    return this.ordersService.advanceOrder(
      reference,
      dto.actorName,
      dto.expectedVersion,
    );
  }

  @Post('orders/:reference/hold')
  @HttpCode(HttpStatus.OK)
  holdOrder(
    @Param('reference') reference: string,
    @Body() dto: HoldOrderDto,
  ) {
    return this.ordersService.holdOrder(
      reference,
      dto.actorName,
      dto.expectedVersion,
      dto.reason,
    );
  }

  @Post('orders/:reference/unhold')
  @HttpCode(HttpStatus.OK)
  unholdOrder(
    @Param('reference') reference: string,
    @Body() dto: UnholdOrderDto,
  ) {
    return this.ordersService.unholdOrder(
      reference,
      dto.actorName,
      dto.expectedVersion,
    );
  }

  @Post('customer/status')
  @HttpCode(HttpStatus.OK)
  lookupCustomerStatus(@Body() dto: CustomerStatusDto, @Req() req: Request) {
    const clientKey = req.ip || 'unknown';
    if (!this.customerRateLimiter.allow(clientKey)) {
      throw new HttpException(
        'Too many status checks. Please wait a minute and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.ordersService.lookupCustomerStatus(dto.reference, dto.email);
  }
}
