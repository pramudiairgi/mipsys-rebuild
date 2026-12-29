'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  Plus,
  Search,
  Pencil,
  RefreshCcw,
  Eye,
} from 'lucide-react';
import { useAuth } from '@/src/lib/auth-context';
import { cn } from '@/src/lib/utils';
import { formatIDR } from '@/src/lib/invoice-calc';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import { PageHeader } from '@/src/components/ui/page-header';
import { DataTable } from '@/src/components/ui/data-table';
import type { Column } from '@/src/components/ui/data-table';
import { PODetailModal } from '@/src/features/part-order/components/PODetailModal';
import { usePurchaseOrders } from '@/src/features/part-order/hooks/usePurchaseOrder';
import {
  PO_STATUS_BADGE,
  PO_STATUS_LABEL,
} from '@/src/features/part-order/types';
import type { PurchaseOrder, PoStatus } from '@/src/features/part-order/types';
import { POStatusBadge } from '@/src/features/part-order/components/POStatusBadge';
import { Badge } from '@/src/components/ui/badge';
import {
  isAutoPoNumber,
  summarizePurchaseOrders,
} from '@/src/features/part-order/utils/po-summary';

export default function PartOrderPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const { data: orders, isLoading, refetch } = usePurchaseOrders();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<PoStatus | 'ALL'>('ALL');
  const [selectedPoId, setSelectedPoId] = useState<number | null>(null);

  const filteredOrders = useMemo(() => {
    let result = orders;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter(
        (o) =>
          o.poNumber.toLowerCase().includes(q) ||
          o.supplierName.toLowerCase().includes(q) ||
          o.items?.some((i) => i.partName?.toLowerCase().includes(q)),
      );
    }
    if (statusFilter !== 'ALL') {
      result = result.filter((o) => o.status === statusFilter);
    }
    return result;
  }, [orders, searchTerm, statusFilter]);

  const summary = useMemo(() => summarizePurchaseOrders(orders), [orders]);

  const statusFilters = [
    { value: 'ALL' as const, label: 'Semua' },
    ...Object.entries(PO_STATUS_LABEL).map(([key, label]) => ({
      value: key as PoStatus,
      label,
    })),
  ];

  const pctOfTotal = (count: number) =>
    summary.total > 0 ? Math.round((count / summary.total) * 100) : 0;

  const kpis = [
    {
      label: 'Total Order',
      value: summary.total,
      detail: formatIDR(summary.totalValue),
    },
    {
      label: 'Dalam Proses',
      value: summary.inProgress,
      detail: `${pctOfTotal(summary.inProgress)}% • ${formatIDR(summary.inProgressValue)}`,
    },
    {
      label: 'Diterima',
      value: summary.received,
      detail: `${pctOfTotal(summary.received)}% • ${formatIDR(summary.receivedValue)}`,
    },
    {
      label: 'Dibatalkan',
      value: summary.cancelled,
      detail: `${pctOfTotal(summary.cancelled)}% • ${formatIDR(summary.cancelledValue)}`,
    },
  ];

  const columns: Column<PurchaseOrder>[] = [
    {
      header: 'No. PO',
      cell: (order) => (
        <span className="flex items-center gap-2 font-bold text-[var(--foreground)]">
          {order.poNumber}
          {isAutoPoNumber(order.poNumber) && (
            <Badge variant="outline">AUTO</Badge>
          )}
        </span>
      ),
    },
    {
      header: 'Supplier',
      cell: (order) => (
        <span className="font-bold text-[var(--muted-foreground)]">
          {order.supplierName}
        </span>
      ),
    },
    {
      header: 'Item',
      cell: (order) => (
        <span className="text-sm text-[var(--muted-foreground)] font-medium max-w-[200px] truncate block">
          {order.items
            ? order.items
              .map(
                (i) =>
                  `${i.partName || `#${i.sparePartId}`} (x${i.quantity})`,
              )
              .join(', ')
            : '-'}
        </span>
      ),
    },
    {
      header: 'Model',
      cell: (order) => (
        <span className="text-sm text-[var(--muted-foreground)] font-medium max-w-[150px] truncate block">
          {order.items
            ? [
              ...new Set(order.items.map((i) => i.modelName).filter(Boolean)),
            ].join(', ') || '-'
            : '-'}
        </span>
      ),
    },
    {
      header: 'Status',
      headerClassName: 'text-center',
      cell: (order) => (
        <div className="flex justify-center">
          <POStatusBadge status={order.status} />
        </div>
      ),
    },
    {
      header: 'Total Estimasi',
      headerClassName: 'text-right',
      cell: (order) => (
        <span className="font-bold text-[var(--primary)] tracking-tight block text-right">
          Rp {parseFloat(order.totalAmount || '0').toLocaleString('id-ID')}
        </span>
      ),
    },
    {
      header: 'Aksi',
      headerClassName: 'text-center',
      cell: (order) => (
        <div className="flex items-center justify-center gap-2">
          {isAdmin && order.status === 'DRAFT' && (
            <Link href={`/part-order/new?id=${order.id}`}>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-xl hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] transition-all"
                aria-label="Edit pesanan"
              >
                <Pencil size={18} aria-hidden="true" />
              </Button>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSelectedPoId(order.id)}
            className="h-10 w-10 rounded-xl hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
            aria-label="Lihat detail pesanan"
          >
            <Eye size={18} aria-hidden="true" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Part Order Management"
        subtitle="Sistem pengadaan suku cadang dan pemesanan ke supplier. Auto-PO dibuat sebagai Draft saat stok part habis (0); status stok menipis tetap mengikuti stok minimum."
      >
        <div className="flex gap-2">
          <Button
            onClick={refetch}
            variant="outline"
            className="h-12 w-12 p-0 rounded-xl"
            aria-label="Muat ulang data"
          >
            <RefreshCcw
              size={18}
              className={isLoading ? 'motion-safe:animate-spin' : ''}
              aria-hidden="true"
            />
          </Button>
          {isAdmin && (
            <Link href="/part-order/new">
              <Button className="bg-[var(--primary)] hover:bg-[var(--primary)]/90 text-[var(--primary-foreground)] font-black px-6 py-6 rounded-xl shadow-xl transition-all flex gap-2 uppercase text-xs tracking-widest border-none">
                <Plus size={18} strokeWidth={3} /> Buat Order Baru
              </Button>
            </Link>
          )}
        </div>
      </PageHeader>
      <div className="grid gap-3 ">
        {/* Card status */}
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan Part Order</CardTitle>
            <CardDescription>Status pengadaan suku cadang</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              {kpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="space-y-1 rounded-xl bg-muted/40 p-3"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {kpi.label}
                  </p>
                  <p className="font-heading text-2xl font-semibold tabular-nums">
                    {kpi.value.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    {kpi.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                <span className="font-medium text-[var(--foreground)]">
                  Progres Penerimaan Barang
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {summary.receivedUnits.toLocaleString('id-ID')}/
                  {summary.orderedUnits.toLocaleString('id-ID')} unit (
                  {summary.receivedUnitPct}%)
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Progres penerimaan barang"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={summary.receivedUnitPct}
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${summary.receivedUnitPct}%` }}
                />
              </div>
              <div className="relative w-full">
                <Search
                  className="absolute left-4 top-6 -translate-y-1/2 text-[var(--muted-foreground)]"
                  size={18}
                  aria-hidden="true"
                />
                <Input
                  placeholder="Cari nama item..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-12 h-12 border-none bg-[var(--muted)]/50 rounded-xl font-bold focus-visible:ring-1 focus-visible:ring-primary text-[var(--foreground)]"
                />
              </div>
              <div className="space-y-2">
                <p className="micro-label text-muted-foreground">
                  Rincian Status
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.entries(PO_STATUS_LABEL) as [PoStatus, string][]).map(
                    ([status, label]) => {
                      const count = summary.statusCounts[status];
                      const isActive = statusFilter === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={count === 0 && !isActive}
                          aria-pressed={isActive}
                          onClick={() =>
                            setStatusFilter(isActive ? 'ALL' : status)
                          }
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold transition-all',
                            PO_STATUS_BADGE[status],
                            isActive
                              ? 'ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--card)]'
                              : 'hover:brightness-110',
                            count === 0 && !isActive && 'opacity-35',
                          )}
                        >
                          {label}
                          <span className="rounded-full bg-black/20 px-1.5 py-px text-[10px] leading-none tabular-nums">
                            {count}
                          </span>
                        </button>
                      );
                    },
                  )}
                </div>
              </div>
            </div>
          </CardContent>
          <CardFooter className="text-[11px] text-muted-foreground">
            Nilai tidak termasuk {summary.cancelled.toLocaleString('id-ID')} PO
            dibatalkan.
          </CardFooter>
        </Card>
      </div>

      <DataTable
        columns={columns}
        data={filteredOrders}
        keyExtractor={(order) => order.id}
        isLoading={isLoading}
        headerTitle={
          <>
            <ShoppingBag size={16} aria-hidden="true" /> Daftar Pesanan Suku
            Cadang
          </>
        }
        footer={
          <p className="text-[10px] font-black text-[var(--muted-foreground)] uppercase tracking-widest italic">
            Menampilkan {filteredOrders.length} dari {orders.length} pesanan
          </p>
        }
        onRowClick={(order) => setSelectedPoId(order.id)}
      />

      {selectedPoId && (
        <PODetailModal
          poId={selectedPoId}
          onClose={() => setSelectedPoId(null)}
          onRefresh={refetch}
        />
      )}
    </div>
  );
}
