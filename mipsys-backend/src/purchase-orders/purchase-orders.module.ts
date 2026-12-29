import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { StockMovementsModule } from '../stock-movements/stock-movements.module';
import { InventoryModule } from '../inventory/inventory.module';
import { SuppliersModule } from '../suppliers/suppliers.module';
import { PurchaseOrdersController } from './purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders.service';
import { PoItemsService } from './po-items.service';

@Module({
  imports: [
    DatabaseModule,
    StockMovementsModule,
    InventoryModule,
    SuppliersModule,
  ],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService, PoItemsService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
