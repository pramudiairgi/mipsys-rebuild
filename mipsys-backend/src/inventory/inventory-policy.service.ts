import { Injectable } from '@nestjs/common';
import { inventoryConfig } from '../config';
import { isActivePoStatus } from '../purchase-orders/po-state-machine.guard';

export type StockStatus = 'ok' | 'low' | 'empty';

export interface StockSnapshot {
  stock: number;
  minStock?: number | null;
}

export function computeStockStatus(part: StockSnapshot): StockStatus {
  const stock = Number(part.stock ?? 0);
  const minStock = Number(part.minStock ?? 0);
  if (stock <= 0) return 'empty';
  if (stock < minStock) return 'low';
  return 'ok';
}

export function withStockStatus<T extends StockSnapshot>(
  part: T
): T & { stockStatus: StockStatus } {
  return {
    ...part,
    stockStatus: computeStockStatus(part),
  };
}

/**
 * Kebijakan terpusat stok dan auto-PO. Aturan yang sama dipakai oleh
 * StockCommandService (pemicu event) dan InventoryListener (pembuatan PO).
 */
@Injectable()
export class InventoryPolicyService {
  get autoPoTriggerStock(): number {
    return inventoryConfig.autoPoTriggerStock;
  }

  shouldTriggerAutoPo(stock: number): boolean {
    return Number(stock) <= this.autoPoTriggerStock;
  }

  resolveReorderQty(part: { reorderQty?: number | null }): number {
    const configured = part.reorderQty ?? inventoryConfig.defaultReorderQty;
    const parsed = Math.floor(Number(configured));
    return Math.max(1, Number.isFinite(parsed) ? parsed : 1);
  }

  resolveUnitPrice(part: { price?: number | string | null }): number {
    const parsed = Number(part.price ?? 0);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  isActivePoStatus(status: string): boolean {
    return isActivePoStatus(status);
  }

  computeStockStatus(part: StockSnapshot): StockStatus {
    return computeStockStatus(part);
  }
}
