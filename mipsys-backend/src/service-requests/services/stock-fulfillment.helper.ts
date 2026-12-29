import { BadRequestException, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { orderParts } from '../../database/schema';
import { DrizzleTx } from '../../database/types';
import type { StockCommandService } from '../../inventory/stock-command.service';
import type { StockLevelChangedEvent } from '../../inventory/events/stock-level-changed.event';

export type OrderPartRow = typeof orderParts.$inferSelect;

export type PartFulfillmentResult = {
  reservedCount: number;
  awaitingCount: number;
  allReserved: boolean;
  events: StockLevelChangedEvent[];
};

type StockReserver = Pick<StockCommandService, 'reserveStock'>;
type StockEventEmitter = Pick<StockCommandService, 'emitStockLevelChanged'>;

/** Status part yang belum direservasi/dipotong stoknya. */
export function isUnreservedPartStatus(status: string | null | undefined) {
  return status === 'PROPOSED' || status === 'OUT_OF_STOCK';
}

/**
 * Memproses semua part yang belum direservasi (PROPOSED/OUT_OF_STOCK).
 *
 * - Part IN_STOCK dianggap sudah pernah dipotong stoknya sehingga tidak
 *   disentuh lagi (mencegah double deduction saat approval ulang).
 * - Part yang tersedia tetap direservasi walau part lain kurang stok
 *   (pemenuhan parsial); part yang kurang ditandai OUT_OF_STOCK.
 * - Part diurutkan berdasarkan sparePartId agar urutan lock spare_parts
 *   konsisten dan tidak menimbulkan deadlock antar transaksi.
 * - Event auto-PO dikumpulkan dan wajib dipancarkan pemanggil setelah
 *   transaksi commit.
 */
export async function fulfillUnreservedParts(
  tx: DrizzleTx,
  stockCommand: StockReserver,
  ticketNumber: string,
  performedBy: number | null,
  parts: OrderPartRow[]
): Promise<PartFulfillmentResult> {
  const unreserved = parts
    .filter((p) => isUnreservedPartStatus(p.status))
    .sort((a, b) => {
      const pa = a.sparePartId ?? Number.MAX_SAFE_INTEGER;
      const pb = b.sparePartId ?? Number.MAX_SAFE_INTEGER;
      return pa === pb ? a.id - b.id : pa - pb;
    });

  let reservedCount = 0;
  const events: StockLevelChangedEvent[] = [];

  for (const part of unreserved) {
    let reserved = false;
    if (part.sparePartId != null) {
      try {
        const reserveResult = await stockCommand.reserveStock(
          part.sparePartId,
          part.quantity,
          ticketNumber,
          performedBy,
          tx
        );
        reserved = true;
        reservedCount += 1;
        if (reserveResult.needsAutoPo) {
          events.push({
            sparePartId: reserveResult.sparePartId,
            newStock: reserveResult.newStock,
            performedBy,
            srTicketNumber: ticketNumber,
          });
        }
      } catch (error) {
        if (
          !(error instanceof BadRequestException) &&
          !(error instanceof NotFoundException)
        ) {
          throw error;
        }
      }
    }

    await tx
      .update(orderParts)
      .set({
        status: reserved ? 'IN_STOCK' : 'OUT_OF_STOCK',
        updatedAt: new Date(),
      })
      .where(eq(orderParts.id, part.id));
  }

  const awaitingCount = unreserved.length - reservedCount;
  return {
    reservedCount,
    awaitingCount,
    allReserved: awaitingCount === 0,
    events,
  };
}

/** Memancarkan event stok setelah transaksi yang memotong stok commit. */
export function emitStockLevelEvents(
  stockCommand: StockEventEmitter,
  events: StockLevelChangedEvent[]
) {
  for (const event of events) {
    stockCommand.emitStockLevelChanged(event);
  }
}
