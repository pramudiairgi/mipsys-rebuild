import { Injectable, Inject, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { and, eq, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../database/schema';
import { spareParts, purchaseOrders, poItems } from '../../database/schema';
import type { StockLevelChangedEvent } from '../events/stock-level-changed.event';
import { InventoryPolicyService } from '../inventory-policy.service';
import { SuppliersService } from '../../suppliers/suppliers.service';
import { ACTIVE_PO_STATUSES } from '../../purchase-orders/po-state-machine.guard';
import {
  AUTO_PO_NUMBER_PREFIX,
  nextPoNumber,
} from '../../purchase-orders/po-number.util';

@Injectable()
export class InventoryListener {
  private readonly logger = new Logger(InventoryListener.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>,
    private readonly policy: InventoryPolicyService,
    private readonly suppliers: SuppliersService
  ) {}

  @OnEvent('stock.level-changed')
  async handleStockLevelChanged(payload: StockLevelChangedEvent) {
    const { sparePartId, performedBy, srTicketNumber } = payload;

    try {
      const part = await this.db.query.spareParts.findFirst({
        where: eq(spareParts.id, sparePartId),
        columns: {
          id: true,
          partName: true,
          modelName: true,
          minStock: true,
          reorderQty: true,
          preferredSupplierId: true,
          price: true,
          stock: true,
        },
      });

      // Verifikasi ulang stok aktual sebelum transaksi: bisa saja sudah diisi
      // ulang setelah event dipancarkan. Pengecekan final tetap dilakukan di
      // dalam transaksi setelah baris spare part dikunci.
      if (!part || !this.policy.shouldTriggerAutoPo(part.stock)) return;

      await this.db.transaction(async (tx) => {
        // Kunci baris part untuk menyerialkan pembuatan auto-PO saat dua
        // transaksi bersamaan membuat stok part yang sama habis.
        const [lockedPart] = await tx
          .select({
            id: spareParts.id,
            partName: spareParts.partName,
            modelName: spareParts.modelName,
            minStock: spareParts.minStock,
            reorderQty: spareParts.reorderQty,
            preferredSupplierId: spareParts.preferredSupplierId,
            price: spareParts.price,
            stock: spareParts.stock,
          })
          .from(spareParts)
          .where(eq(spareParts.id, sparePartId))
          .for('update');

        if (!lockedPart) return;
        if (!this.policy.shouldTriggerAutoPo(lockedPart.stock)) return;

        const activePoItems = await tx
          .select({ id: purchaseOrders.id })
          .from(purchaseOrders)
          .innerJoin(poItems, eq(poItems.purchaseOrderId, purchaseOrders.id))
          .where(
            and(
              eq(poItems.sparePartId, lockedPart.id),
              inArray(purchaseOrders.status, [...ACTIVE_PO_STATUSES])
            )
          )
          .limit(1);

        if (activePoItems.length > 0) return;

        const supplier = await this.suppliers.resolveForPart(lockedPart);
        const currentStock = lockedPart.stock;
        const reorderQty = this.policy.resolveReorderQty(lockedPart);
        const unitPrice = this.policy.resolveUnitPrice(lockedPart);
        const subtotal = reorderQty * unitPrice;
        const notes = [
          `Auto-PO: ${lockedPart.partName}${lockedPart.modelName ? ` (${lockedPart.modelName})` : ''} stok habis (${currentStock} <= ${this.policy.autoPoTriggerStock}).`,
          ...(srTicketNumber ? [`Dipicu dari ${srTicketNumber}.`] : []),
          ...(performedBy != null ? [`Oleh staff #${performedBy}.`] : []),
          ...(unitPrice <= 0 ? ['Harga master belum diisi.'] : []),
        ].join(' ');

        const poNumber = await nextPoNumber(tx, AUTO_PO_NUMBER_PREFIX);

        const [poResult] = await tx
          .insert(purchaseOrders)
          .values({
            poNumber,
            supplierName: supplier.name,
            status: 'DRAFT',
            requestedBy: performedBy ?? null,
            notes,
            totalAmount: subtotal,
          })
          .returning({ id: purchaseOrders.id });

        await tx.insert(poItems).values({
          purchaseOrderId: poResult.id,
          sparePartId: lockedPart.id,
          partName: lockedPart.partName,
          modelName: lockedPart.modelName ?? null,
          quantity: reorderQty,
          unitPrice,
          receivedQty: 0,
          subtotal,
        });
      });
    } catch (error) {
      this.logger.error(
        `[AUTO_PO] Gagal membuat PO otomatis untuk part #${sparePartId}:`,
        error
      );
    }
  }
}
