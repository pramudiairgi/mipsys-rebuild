import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { eq, desc, ilike, inArray } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { purchaseOrders, poItems, spareParts } from '../database/schema';
import { CreatePoHeaderDto, CreatePoItemDto } from './dto/create-po-header.dto';
import { ReceivePoDto } from './dto/receive-po.dto';
import { StockMovementsService } from '../stock-movements/stock-movements.service';
import { PoItemsService } from './po-items.service';
import {
  PartCompatibilityService,
  normalizeModelName,
} from '../inventory/part-compatibility.service';
import { validatePoTransition, PoStatusType } from './po-state-machine.guard';
import { DrizzleTx } from '../database/types';
import { SuppliersService } from '../suppliers/suppliers.service';
import { PO_NUMBER_PREFIX, nextPoNumber } from './po-number.util';
import { inventoryConfig } from '../config';

type PoItem = typeof poItems.$inferSelect;

export function poItemModelMatchesPart(
  itemModelName: string | null | undefined,
  partModelName: string | null | undefined
): boolean {
  if (!itemModelName?.trim()) return true;
  return (
    normalizeModelName(itemModelName) === normalizeModelName(partModelName)
  );
}

/**
 * PO DRAFT hanya boleh diajukan ke approval bila seluruh item memiliki harga
 * satuan > 0 dan total PO > 0. Dipisah agar aturan ini mudah diuji dan pesan
 * error konsisten antara API dan UI.
 */
export function validatePoRequestable(
  items: Array<{ partName?: string | null; unitPrice: number | string | null }>,
  totalAmount: number | string | null | undefined
): void {
  if (!items || items.length === 0) {
    throw new BadRequestException(
      'PO tidak dapat diajukan karena belum memiliki item.'
    );
  }
  const zeroPriceItems = items.filter(
    (item) => !(Number(item.unitPrice ?? 0) > 0)
  );
  if (zeroPriceItems.length > 0) {
    const names = zeroPriceItems
      .map((item) => item.partName?.trim() || 'tanpa nama')
      .join(', ');
    throw new BadRequestException(
      `PO tidak dapat diajukan karena harga satuan item berikut masih 0: ${names}. Isi harga satuan terlebih dahulu.`
    );
  }
  if (!(Number(totalAmount ?? 0) > 0)) {
    throw new BadRequestException(
      'PO tidak dapat diajukan karena total PO masih 0. Isi harga item terlebih dahulu.'
    );
  }
}

@Injectable()
export class PurchaseOrdersService {
  private readonly logger = new Logger(PurchaseOrdersService.name);

  constructor(
    @Inject('DB_CONNECTION') private db: NodePgDatabase<typeof schema>,
    private stockMovementsService: StockMovementsService,
    private poItemsService: PoItemsService,
    private compatService: PartCompatibilityService,
    private eventEmitter: EventEmitter2,
    private suppliersService: SuppliersService
  ) {}

  validateTransition(current: PoStatusType, next: PoStatusType) {
    validatePoTransition(current, next);
  }

  private async enrichItems(items: PoItem[]) {
    const nullPartIds = items.flatMap((i) =>
      !i.partName && i.sparePartId ? [i.sparePartId] : []
    );
    if (nullPartIds.length === 0) return items;

    const parts = await this.db.query.spareParts.findMany({
      where: inArray(spareParts.id, nullPartIds),
    });
    const partsMap = new Map(parts.map((p) => [p.id, p]));

    return items.map((item) => {
      if (!item.partName && item.sparePartId) {
        const sp = partsMap.get(item.sparePartId);
        if (sp) {
          return {
            ...item,
            partName: sp.partName,
            modelName: item.modelName || sp.modelName,
          };
        }
      }
      return item;
    });
  }

  async findAll() {
    const orders = await this.db.query.purchaseOrders.findMany({
      orderBy: [desc(purchaseOrders.createdAt)],
    });

    if (orders.length === 0) return [];

    const orderIds = orders.map((o) => o.id);
    let allItems = await this.db.query.poItems.findMany({
      where: inArray(poItems.purchaseOrderId, orderIds),
    });

    allItems = await this.enrichItems(allItems);

    const itemsByPoId: Map<number, typeof allItems> = new Map();
    for (const item of allItems) {
      const key = item.purchaseOrderId;
      if (!itemsByPoId.has(key)) itemsByPoId.set(key, []);
      itemsByPoId.get(key)!.push(item);
    }

    return orders.map((o) => ({
      ...o,
      items: itemsByPoId.get(o.id) ?? [],
    }));
  }

  async findOne(id: number) {
    const po = await this.db.query.purchaseOrders.findFirst({
      where: eq(purchaseOrders.id, id),
    });
    if (!po) throw new NotFoundException(`PO ID ${id} tidak ditemukan.`);

    let items = await this.poItemsService.getItemsByPO(id);
    items = await this.enrichItems(items);
    return { ...po, items };
  }

  private mergeDuplicateItems(items: CreatePoItemDto[]): CreatePoItemDto[] {
    const map = new Map<string, CreatePoItemDto>();
    for (const item of items) {
      const key = normalizePoItemKey(item);
      const existing = map.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        map.set(key, { ...item });
      }
    }
    return Array.from(map.values());
  }

  private async validateItems(
    tx: DrizzleTx,
    items: CreatePoItemDto[]
  ): Promise<void> {
    const partIds = [
      ...new Set(
        items
          .map((item) => item.sparePartId)
          .filter((id): id is number => typeof id === 'number')
      ),
    ];
    if (partIds.length === 0) return;

    const parts = await tx.query.spareParts.findMany({
      where: inArray(spareParts.id, partIds),
      columns: { id: true, partName: true, modelName: true },
    });
    const partsById = new Map(parts.map((part) => [part.id, part]));

    for (const item of items) {
      if (!item.sparePartId) continue;
      const part = partsById.get(item.sparePartId);
      if (!part) {
        throw new BadRequestException(
          `Part ID ${item.sparePartId} tidak ditemukan.`
        );
      }
      if (!poItemModelMatchesPart(item.modelName, part.modelName)) {
        throw new BadRequestException(
          `Item "${item.partName || part.partName}" memakai part master dengan model "${part.modelName}", tidak cocok dengan model yang dipilih "${item.modelName}". Pilih part lain atau buat part baru.`
        );
      }
    }
  }

  async create(dto: CreatePoHeaderDto, requestedBy?: number) {
    dto.items = this.mergeDuplicateItems(dto.items);
    const supplier = await this.suppliersService.resolveForPo(dto);

    return this.db.transaction(async (tx) => {
      if (!dto.items || dto.items.length === 0) {
        throw new BadRequestException('PO harus memiliki minimal 1 item');
      }

      await this.validateItems(tx, dto.items);

      const poNumber = await nextPoNumber(tx, PO_NUMBER_PREFIX);
      let totalAmount = 0;

      for (const item of dto.items) {
        totalAmount += item.quantity * item.unitPrice;
      }

      const [poResult] = await tx
        .insert(purchaseOrders)
        .values({
          poNumber,
          supplierName: supplier.name,
          status: 'DRAFT',
          requestedBy: requestedBy ?? null,
          notes: dto.notes?.trim() ?? null,
          totalAmount,
        })
        .returning({ id: purchaseOrders.id });

      await this.poItemsService.addItems(tx, poResult.id, dto.items);

      return { success: true, id: poResult.id, poNumber };
    });
  }

  async update(id: number, dto: CreatePoHeaderDto) {
    dto.items = this.mergeDuplicateItems(dto.items);

    const po = await this.findOne(id);
    const currentStatus = po.status as PoStatusType;
    if (currentStatus !== 'DRAFT') {
      throw new BadRequestException('Hanya PO status DRAFT yang bisa diedit.');
    }

    const supplier = await this.suppliersService.resolveForPo(dto);

    return this.db.transaction(async (tx) => {
      await this.validateItems(tx, dto.items);

      let totalAmount = 0;
      for (const item of dto.items) {
        totalAmount += item.quantity * item.unitPrice;
      }

      await tx
        .update(purchaseOrders)
        .set({
          supplierName: supplier.name,
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
          totalAmount,
          updatedAt: new Date(),
        })
        .where(eq(purchaseOrders.id, id));

      await this.poItemsService.deleteItemsByPO(tx, id);
      await this.poItemsService.addItems(tx, id, dto.items);

      return { success: true, id, poNumber: po.poNumber };
    });
  }

  async updateStatus(
    id: number,
    newStatus: PoStatusType,
    performedBy?: number
  ) {
    const po = await this.findOne(id);
    const currentStatus = po.status as PoStatusType;

    this.validateTransition(currentStatus, newStatus);

    if (currentStatus === 'DRAFT' && newStatus === 'REQUESTED') {
      validatePoRequestable(po.items ?? [], po.totalAmount);
    }

    const updates: Record<string, unknown> = {
      status: newStatus,
      updatedAt: new Date(),
    };

    if (newStatus === 'APPROVED') updates.approvedBy = performedBy;
    if (newStatus === 'ORDERED')
      updates.orderDate = new Date().toISOString().split('T')[0];
    if (newStatus === 'RECEIVED')
      updates.receivedDate = new Date().toISOString().split('T')[0];

    await this.db
      .update(purchaseOrders)
      .set(updates)
      .where(eq(purchaseOrders.id, id));

    return { success: true, message: `Status PO #${id} → ${newStatus}` };
  }

  async receivePO(id: number, dto: ReceivePoDto) {
    const receivedSparePartIds: number[] = [];

    const result = await this.db.transaction(async (tx) => {
      const po = await tx.query.purchaseOrders.findFirst({
        where: eq(purchaseOrders.id, id),
      });
      if (!po) throw new NotFoundException(`PO ID ${id} tidak ditemukan.`);

      const currentStatus = po.status as PoStatusType;
      this.validateTransition(currentStatus, 'RECEIVED');

      const items = await tx.query.poItems.findMany({
        where: eq(poItems.purchaseOrderId, id),
      });

      let allFullyReceived = true;

      for (const receiveItem of dto.items) {
        const poItem = items.find((i) => i.id === receiveItem.poItemId);
        if (!poItem)
          throw new BadRequestException(
            `Item ID ${receiveItem.poItemId} tidak ditemukan.`
          );

        let sparePartId: number | null = poItem.sparePartId ?? null;

        if (sparePartId) {
          const linkedPart = await tx.query.spareParts.findFirst({
            where: eq(spareParts.id, sparePartId),
            columns: { id: true, partName: true, modelName: true },
          });
          if (!linkedPart) {
            throw new BadRequestException(
              `Part ID ${sparePartId} untuk item "${poItem.partName || `#${poItem.id}`}" tidak ditemukan.`
            );
          }
          if (!poItemModelMatchesPart(poItem.modelName, linkedPart.modelName)) {
            throw new BadRequestException(
              `Model item "${poItem.partName || linkedPart.partName}" (${poItem.modelName}) tidak cocok dengan model part master (${linkedPart.modelName}). Perbaiki PO terlebih dahulu.`
            );
          }
        }

        if (!sparePartId) {
          const partName = poItem.partName || `PO Item #${poItem.id}`;

          const candidates = await tx.query.spareParts.findMany({
            where: ilike(spareParts.partName, partName.trim()),
            limit: 20,
          });
          const existingPart =
            candidates.find((c) =>
              poItemModelMatchesPart(poItem.modelName, c.modelName)
            ) ?? null;

          if (existingPart) {
            sparePartId = existingPart.id;
            await tx
              .update(poItems)
              .set({ sparePartId, partName })
              .where(eq(poItems.id, poItem.id));
            if (poItem.modelName) {
              const categoryId = await this.compatService.resolveCategoryId(
                poItem.modelName,
                tx
              );
              if (categoryId !== null) {
                await this.compatService.ensureCompatibility(
                  sparePartId,
                  categoryId,
                  dto.performedBy ?? null,
                  tx
                );
              }
            }
          } else {
            const [newPart] = await tx
              .insert(spareParts)
              .values({
                partName,
                modelName: poItem.modelName || null,
                stock: 0,
                minStock: inventoryConfig.defaultMinStock,
                price: poItem.unitPrice,
              })
              .returning({ id: spareParts.id });
            sparePartId = newPart.id;

            await tx
              .update(spareParts)
              .set({ partCode: String(sparePartId) })
              .where(eq(spareParts.id, sparePartId));

            await tx
              .update(poItems)
              .set({ sparePartId, partName })
              .where(eq(poItems.id, poItem.id));

            if (poItem.modelName) {
              const categoryId = await this.compatService.resolveCategoryId(
                poItem.modelName,
                tx
              );
              if (categoryId !== null) {
                await this.compatService.ensureCompatibility(
                  sparePartId,
                  categoryId,
                  dto.performedBy ?? null,
                  tx
                );
              }
            }
          }
        }

        const currentReceived = poItem.receivedQty || 0;
        const cumulativeReceived = currentReceived + receiveItem.receivedQty;

        if (cumulativeReceived > poItem.quantity) {
          throw new BadRequestException(
            `Qty terima melebihi pesanan untuk item ${poItem.partName || `#${sparePartId}`}. Sudah diterima: ${currentReceived}, ingin menerima: ${receiveItem.receivedQty}, total pesanan: ${poItem.quantity}.`
          );
        }

        await this.poItemsService.updateReceivedQty(
          tx,
          poItem.id,
          receiveItem.receivedQty
        );

        await this.stockMovementsService.createMovement(
          {
            sparePartId,
            quantity: receiveItem.receivedQty,
            movementType: 'PO_RECEIVE',
            referenceType: 'PO_TICKET',
            referenceId: po.poNumber,
            performedBy: dto.performedBy,
          },
          tx
        );

        await this.stockMovementsService.updateStock(
          tx,
          sparePartId,
          receiveItem.receivedQty,
          'PO_RECEIVE'
        );

        if (Number(poItem.unitPrice) > 0) {
          await tx
            .update(spareParts)
            .set({
              price: poItem.unitPrice,
              updatedAt: new Date(),
            })
            .where(eq(spareParts.id, sparePartId));
        }

        if (cumulativeReceived < poItem.quantity) {
          allFullyReceived = false;
        }

        receivedSparePartIds.push(sparePartId);
      }

      const finalStatus = allFullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

      await tx
        .update(purchaseOrders)
        .set({
          status: finalStatus,
          receivedDate:
            finalStatus === 'RECEIVED'
              ? new Date().toISOString().split('T')[0]
              : po.receivedDate,
          updatedAt: new Date(),
        })
        .where(eq(purchaseOrders.id, id));

      return {
        success: true,
        status: finalStatus,
        message: `PO #${id} → ${finalStatus}`,
      };
    });

    if (receivedSparePartIds.length > 0) {
      this.eventEmitter.emit('purchase-order.received', {
        receivedSparePartIds,
        performedBy: dto.performedBy,
      });
    }

    return result;
  }
}

export function normalizePoItemKey(item: {
  sparePartId?: number | null;
  partName?: string | null;
  modelName?: string | null;
}): string {
  if (item.sparePartId) return `sp:${item.sparePartId}`;
  const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();
  return `name:${norm(item.partName)}|${norm(item.modelName)}`;
}
