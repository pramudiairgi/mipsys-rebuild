import { Injectable, Inject, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../database/schema';
import {
  serviceRequests,
  orderParts,
  serviceLogs,
} from '../../database/schema';
import { StockCommandService } from '../../inventory/stock-command.service';
import type { StockLevelChangedEvent } from '../../inventory/events/stock-level-changed.event';
import { getBusinessDate } from '../../common/utils/business-date';
import {
  emitStockLevelEvents,
  fulfillUnreservedParts,
  isUnreservedPartStatus,
  type OrderPartRow,
} from '../services/stock-fulfillment.helper';

export interface PoReceivedEvent {
  receivedSparePartIds: number[];
  performedBy?: number | null;
}

@Injectable()
export class ServiceRequestListener {
  private readonly logger = new Logger(ServiceRequestListener.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>,
    private stockCommand: StockCommandService
  ) {}

  @OnEvent('purchase-order.received')
  async handlePoReceived(payload: PoReceivedEvent) {
    const receivedSparePartIds = Array.from(
      new Set(payload.receivedSparePartIds ?? [])
    );
    const performedBy = payload.performedBy ?? null;

    if (receivedSparePartIds.length === 0) return;

    try {
      const awaitingSrs = await this.db.query.serviceRequests.findMany({
        where: eq(serviceRequests.statusService, 'AWAITING_PARTS'),
        columns: { id: true, ticketNumber: true },
      });

      for (const sr of awaitingSrs) {
        try {
          const events = await this.tryTransitionSr(
            sr.id,
            sr.ticketNumber,
            receivedSparePartIds,
            performedBy
          );
          // Event dipancarkan setelah transaksi commit agar auto-PO
          // membaca stok terbaru dan tidak memicu pembelian ganda.
          emitStockLevelEvents(this.stockCommand, events);
        } catch (error) {
          this.logger.error(
            `[SR_AUTO_TRANSITION] Gagal memproses SR ${sr.ticketNumber}:`,
            error
          );
        }
      }
    } catch (error) {
      this.logger.error('[SR_AUTO_TRANSITION] Gagal memproses SR:', error);
    }
  }

  private async tryTransitionSr(
    srId: number,
    ticketNumber: string,
    receivedSparePartIds: number[],
    performedBy: number | null
  ): Promise<StockLevelChangedEvent[]> {
    return this.db.transaction(async (tx) => {
      // Kunci baris SR agar tidak balapan dengan approveQuote/retry/cancel.
      const [sr] = await tx
        .select()
        .from(serviceRequests)
        .where(eq(serviceRequests.id, srId))
        .for('update');

      if (!sr || sr.statusService !== 'AWAITING_PARTS') return [];

      const parts: OrderPartRow[] = await tx.query.orderParts.findMany({
        where: eq(orderParts.serviceRequestId, srId),
      });

      const relevant = parts.some(
        (p) =>
          isUnreservedPartStatus(p.status) &&
          p.sparePartId != null &&
          receivedSparePartIds.includes(p.sparePartId)
      );
      if (!relevant) return [];

      // Jalur reservasi terpusat: hanya part belum IN_STOCK yang diproses,
      // part tersedia tetap direservasi walau part lain masih kurang.
      const fulfillment = await fulfillUnreservedParts(
        tx,
        this.stockCommand,
        ticketNumber,
        performedBy,
        parts
      );

      if (!fulfillment.allReserved) {
        return fulfillment.events;
      }

      const today = getBusinessDate();
      await tx
        .update(serviceRequests)
        .set({
          statusService: 'SERVICE',
          spDate: sr.spDate ?? today,
          updatedAt: new Date(),
        })
        .where(eq(serviceRequests.id, srId));

      await tx.insert(serviceLogs).values({
        serviceRequestId: srId,
        action: 'SR_AUTO_TRANSITION',
        description: `Stok tersedia setelah PO diterima. ${fulfillment.reservedCount} part dipotong dari stok. Status → SERVICE`,
        performedBy,
      });

      return fulfillment.events;
    });
  }
}
