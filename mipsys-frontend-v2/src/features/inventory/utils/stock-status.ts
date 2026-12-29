export type StockStatus = 'ok' | 'low' | 'empty';

export const INVENTORY_POLL_INTERVAL_MS = 30_000;
export const INVENTORY_PAGE_SIZE = 10;

export interface StockSnapshot {
  stock: number;
  minStock?: number | null;
}

export function getStockStatus(part: StockSnapshot): StockStatus {
  const stock = Number(part.stock ?? 0);
  const minStock = Number(part.minStock ?? 0);
  if (stock <= 0) return 'empty';
  if (stock < minStock) return 'low';
  return 'ok';
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  ok: 'OK',
  low: 'LOW',
  empty: 'EMPTY',
};
