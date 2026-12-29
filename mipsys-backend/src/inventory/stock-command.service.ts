import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { eq } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { spareParts } from '../database/schema';
import { StockMovementsService } from '../stock-movements/stock-movements.service';
import { InventoryReadService } from './inventory-read.service';
import { InventoryPolicyService } from './inventory-policy.service';
import { DrizzleTx } from '../database/types';
import type { StockLevelChangedEvent } from './events/stock-level-changed.event';

@Injectable()
export class StockCommandService {
  private readonly logger = new Logger(StockCommandService.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>,
    private readService: InventoryReadService,
    private stockMovementsService: StockMovementsService,
    private eventEmitter: EventEmitter2,
    private policy: InventoryPolicyService
  ) {}

  async addStock(id: number, quantity: number) {
    if (quantity <= 0)
      throw new BadRequestException('Jumlah penambahan harus positif.');

    await this.readService.getPartById(id);

    await this.stockMovementsService.createMovement({
      sparePartId: id,
      quantity,
      movementType: 'ADJUSTMENT',
      notes: `Penambahan stok manual: +${quantity}`,
    });

    await this.stockMovementsService.updateStock(
      this.db,
      id,
      quantity,
      'ADJUSTMENT'
    );

    return { success: true, message: 'Stok berhasil ditambah.' };
  }

  async reduceStock(id: number, quantity: number) {
    if (quantity <= 0)
      throw new BadRequestException('Jumlah pengurangan harus positif.');

    await this.readService.getPartById(id);

    await this.stockMovementsService.createMovement({
      sparePartId: id,
      quantity: -quantity,
      movementType: 'ADJUSTMENT',
      notes: `Pengurangan stok manual: -${quantity}`,
    });

    await this.stockMovementsService.updateStock(
      this.db,
      id,
      -quantity,
      'ADJUSTMENT'
    );

    return { success: true, message: 'Stok berhasil dikurangi.' };
  }

  async reserveStock(
    sparePartId: number,
    quantity: number,
    srTicketNumber: string,
    performedBy: number | null,
    tx?: DrizzleTx
  ) {
    const exec = async (db: DrizzleTx) => {
      // Kunci baris spare part agar dua transaksi yang memotong stok part
      // yang sama berjalan bergantian dan cek stok memakai nilai terbaru.
      const [part] = await db
        .select({
          id: spareParts.id,
          partName: spareParts.partName,
          stock: spareParts.stock,
        })
        .from(spareParts)
        .where(eq(spareParts.id, sparePartId))
        .for('update');

      if (!part)
        throw new NotFoundException(`Part ID ${sparePartId} tidak ditemukan.`);

      if (part.stock === 0 || quantity > part.stock) {
        throw new BadRequestException(
          part.stock === 0
            ? `Stok ${part.partName} kosong.`
            : `Stok ${part.partName} tidak mencukupi. Tersedia: ${part.stock}, dibutuhkan: ${quantity}`
        );
      }

      const newStock = part.stock - quantity;

      await this.stockMovementsService.createMovement(
        {
          sparePartId,
          quantity: -quantity,
          movementType: 'SERVICE_USE',
          referenceType: 'SR_TICKET',
          referenceId: srTicketNumber,
          performedBy: performedBy ?? undefined,
        },
        db
      );

      await this.stockMovementsService.updateStock(
        db,
        sparePartId,
        -quantity,
        'SERVICE_USE'
      );

      return {
        success: true,
        softBlock: false,
        needsAutoPo: this.policy.shouldTriggerAutoPo(newStock),
        autoPoTriggered: false,
        newStock,
        sparePartId,
        message: `Stok ${part.partName} dikurangi ${quantity}`,
      };
    };

    const isRootCaller = !tx;

    const result = tx
      ? await exec(tx)
      : await this.db.transaction((db) => exec(db));

    // Event hanya dipancarkan setelah transaksi commit. Pemanggil yang
    // menyediakan tx (mis. approveQuote) wajib memancarkannya setelah commit.
    if (isRootCaller && result.needsAutoPo) {
      this.emitStockLevelChanged({
        sparePartId: result.sparePartId,
        newStock: result.newStock,
        performedBy,
        srTicketNumber,
      });
    }

    return {
      ...result,
      autoPoTriggered: result.needsAutoPo && isRootCaller,
    };
  }

  emitStockLevelChanged(event: StockLevelChangedEvent) {
    this.eventEmitter.emit('stock.level-changed', event);
  }
}
