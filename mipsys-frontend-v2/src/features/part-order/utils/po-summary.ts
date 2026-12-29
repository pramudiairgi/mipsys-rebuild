import { PO_STATUS_LABEL } from '../types';
import type { PoStatus, PurchaseOrder } from '../types';

export function isAutoPoNumber(poNumber?: string | null): boolean {
  return (poNumber ?? '').startsWith('PO-AUTO-');
}

export const IN_PROGRESS_STATUSES: PoStatus[] = [
  'DRAFT',
  'REQUESTED',
  'APPROVED',
  'ORDERED',
  'SHIPPED',
  'PARTIALLY_RECEIVED',
];

export interface PoSummary {
  total: number;
  totalValue: number;
  inProgress: number;
  inProgressValue: number;
  received: number;
  receivedValue: number;
  cancelled: number;
  cancelledValue: number;
  statusCounts: Record<PoStatus, number>;
  orderedUnits: number;
  receivedUnits: number;
  receivedUnitPct: number;
}

function toNumber(value?: string | number | null): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function summarizePurchaseOrders(orders: PurchaseOrder[]): PoSummary {
  const statusCounts = Object.fromEntries(
    (Object.keys(PO_STATUS_LABEL) as PoStatus[]).map((status) => [status, 0]),
  ) as Record<PoStatus, number>;

  let totalValue = 0;
  let inProgressValue = 0;
  let receivedValue = 0;
  let cancelledValue = 0;
  let orderedUnits = 0;
  let receivedUnits = 0;

  for (const order of orders) {
    statusCounts[order.status] += 1;
    const amount = toNumber(order.totalAmount);

    if (order.status === 'CANCELLED') {
      cancelledValue += amount;
      continue;
    }

    totalValue += amount;

    if (order.status === 'RECEIVED') {
      receivedValue += amount;
    } else {
      inProgressValue += amount;
    }

    for (const item of order.items ?? []) {
      orderedUnits += item.quantity || 0;
      receivedUnits += item.receivedQty || 0;
    }
  }

  const inProgress = IN_PROGRESS_STATUSES.reduce(
    (sum, status) => sum + statusCounts[status],
    0,
  );
  const received = statusCounts.RECEIVED;
  const cancelled = statusCounts.CANCELLED;

  return {
    total: orders.length,
    totalValue,
    inProgress,
    inProgressValue,
    received,
    receivedValue,
    cancelled,
    cancelledValue,
    statusCounts,
    orderedUnits,
    receivedUnits,
    receivedUnitPct:
      orderedUnits > 0
        ? Math.min(100, Math.round((receivedUnits / orderedUnits) * 100))
        : 0,
  };
}
