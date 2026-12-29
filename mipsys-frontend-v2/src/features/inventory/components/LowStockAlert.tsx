'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { inventoryApi, InventoryPart } from '../api/inventory-api';
import {
  getStockStatus,
  INVENTORY_POLL_INTERVAL_MS,
} from '../utils/stock-status';

export function LowStockAlert() {
  const [alerts, setAlerts] = useState<InventoryPart[]>([]);

  useEffect(() => {
    const fetch = () => {
      inventoryApi
        .getLowStockAlert()
        .then(setAlerts)
        .catch(() => setAlerts([]));
    };
    fetch();
    const interval = setInterval(fetch, INVENTORY_POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  if (alerts.length === 0) return null;

  const emptyParts = alerts.filter(
    (p) => getStockStatus(p) === 'empty',
  );
  const lowParts = alerts.filter((p) => getStockStatus(p) === 'low');

  return (
    <div className="space-y-3 mb-5">
      {emptyParts.length > 0 && (
        <div
          className="bg-[var(--destructive)]/10 border border-destructive/30 border-l-4 border-l-destructive rounded-lg p-4 flex items-center gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-300"
          role="alert"
        >
          <div className="p-1.5 bg-[var(--destructive)]/10 rounded-lg">
            <AlertTriangle
              size={20}
              className="text-[var(--destructive)]"
              aria-hidden="true"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-[var(--destructive)]">
              {emptyParts.length} part stok habis (EMPTY)
            </div>
            <div className="text-xs text-[var(--destructive)]/80 mt-0.5 truncate">
              {emptyParts.map((p) => p.partName).join(', ')}
            </div>
          </div>
          <Link
            href="/part-order/new"
            className="shrink-0 px-4 py-2 bg-[var(--destructive)] text-[var(--destructive-foreground)] border-none rounded-md text-sm font-semibold hover:bg-[var(--destructive)]/90 focus:outline-none focus:ring-2 focus:ring-destructive focus:ring-offset-2 transition-all"
          >
            Buat PO Sekarang
          </Link>
        </div>
      )}

      {lowParts.length > 0 && (
        <div
          className="bg-amber-500/10 border border-amber-500/30 border-l-4 border-l-amber-500 rounded-lg p-4 flex items-center gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-2 motion-safe:duration-300"
          role="alert"
        >
          <div className="p-1.5 bg-amber-500/10 rounded-lg">
            <AlertTriangle
              size={20}
              className="text-amber-400"
              aria-hidden="true"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-amber-400">
              {lowParts.length} part stok menipis (LOW)
            </div>
            <div className="text-xs text-amber-400/80 mt-0.5 truncate">
              {lowParts.map((p) => p.partName).join(', ')}
            </div>
          </div>
          <Link
            href="/inventory"
            className="shrink-0 px-4 py-2 border border-amber-500/40 text-amber-400 rounded-md text-sm font-semibold hover:bg-amber-500/10 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 transition-all"
          >
            Lihat Inventory
          </Link>
        </div>
      )}
    </div>
  );
}
