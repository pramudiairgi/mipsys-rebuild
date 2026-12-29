import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { StockMovementsModule } from '../stock-movements/stock-movements.module';
import { InventoryController } from './inventory.controller';
import { SparePartsController } from './spare-parts.controller';
import { InventoryReadService } from './inventory-read.service';
import { InventoryWriteService } from './inventory-write.service';
import { StockCommandService } from './stock-command.service';
import { PartCompatibilityService } from './part-compatibility.service';
import { InventoryListener } from './listeners/inventory.listener';
import { InventoryPolicyService } from './inventory-policy.service';
import { SuppliersModule } from '../suppliers/suppliers.module';

@Module({
  imports: [DatabaseModule, StockMovementsModule, SuppliersModule],
  controllers: [InventoryController, SparePartsController],
  providers: [
    InventoryReadService,
    InventoryWriteService,
    StockCommandService,
    PartCompatibilityService,
    InventoryPolicyService,
    InventoryListener,
  ],
  exports: [
    InventoryReadService,
    InventoryWriteService,
    StockCommandService,
    PartCompatibilityService,
    InventoryPolicyService,
  ],
})
export class InventoryModule {}
