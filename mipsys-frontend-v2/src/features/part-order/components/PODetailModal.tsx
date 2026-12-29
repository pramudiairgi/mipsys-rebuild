'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { poApi } from '../api/po-api';
import { PO_STATUS_LABEL } from '../types';
import type { PurchaseOrder, PoStatus } from '../types';
import { POReceivingModal } from './POReceivingModal';
import { useAuth } from '@/src/lib/auth-context';
import { toast } from 'react-hot-toast';
import { Loader2, Pencil, X } from 'lucide-react';
import { Badge } from '@/src/components/ui/badge';
import { isAutoPoNumber } from '../utils/po-summary';
import { ConfirmDialog } from '@/src/components/ui/confirm-dialog';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Button } from '@/src/components/ui/button';
import { POStatusBadge } from '@/src/features/part-order/components/POStatusBadge';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';

interface PODetailModalProps {
  poId: number;
  onClose: () => void;
  onRefresh: () => void;
}

export function PODetailModal({
  poId,
  onClose,
  onRefresh,
}: PODetailModalProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const [po, setPo] = useState<PurchaseOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showReceiving, setShowReceiving] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  async function loadPO() {
    try {
      const result = await poApi.getById(poId);
      setPo(result);
    } catch {
      toast.error('Gagal memuat detail PO');
      onClose();
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    poApi
      .getById(poId)
      .then((result) => {
        if (!cancelled) setPo(result);
      })
      .catch(() => {
        if (!cancelled) {
          toast.error('Gagal memuat detail PO');
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poId]);

  async function handleStatusChange(newStatus: PoStatus) {
    setStatusLoading(true);
    try {
      await poApi.updateStatus(poId, newStatus);
      toast.success(`Status PO → ${PO_STATUS_LABEL[newStatus]}`);
      await loadPO();
      onRefresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Gagal update status',
      );
    } finally {
      setStatusLoading(false);
    }
  }

  if (isLoading) {
    return (
      <Dialog
        open
        onOpenChange={(isOpen) => {
          if (!isOpen) onClose();
        }}
      >
        <DialogContent className="sm:max-w-3xl" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Memuat detail PO</DialogTitle>
            <DialogDescription>Mohon tunggu sebentar.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 animate-pulse bg-muted" />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (!po) return null;

  const totalReceived =
    po.items?.reduce((sum, i) => sum + (i.receivedQty || 0), 0) ?? 0;
  const totalOrdered = po.items?.reduce((sum, i) => sum + i.quantity, 0) ?? 0;

  const statusActions: Record<
    string,
    { label: string; handler: () => void; roles: string[] } | null
  > = {
    DRAFT: {
      label: 'Minta Approval',
      handler: () => handleStatusChange('REQUESTED'),
      roles: ['ADMIN', 'TECHNICIAN'],
    },
    REQUESTED: {
      label: 'Setujui',
      handler: () => handleStatusChange('APPROVED'),
      roles: ['ADMIN'],
    },
    APPROVED: {
      label: 'Pesan ke Pusat',
      handler: () => handleStatusChange('ORDERED'),
      roles: ['ADMIN'],
    },
    ORDERED: {
      label: 'Tandai Dikirim',
      handler: () => handleStatusChange('SHIPPED'),
      roles: ['ADMIN'],
    },
  };

  const rawAction = statusActions[po.status];
  const primaryAction =
    rawAction && rawAction.roles.includes(user?.role ?? '') ? rawAction : null;
  const canReceive =
    isAdmin && (po.status === 'SHIPPED' || po.status === 'PARTIALLY_RECEIVED');
  const canCancel = isAdmin && !['RECEIVED', 'CANCELLED'].includes(po.status);

  function formatRupiah(value?: string | number | null) {
    return `Rp ${new Intl.NumberFormat('id-ID').format(Number(value) || 0)}`;
  }

  function formatDate(value?: string | null) {
    return value ? new Date(value).toLocaleDateString('id-ID') : '-';
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(isOpen) => {
          if (!isOpen) onClose();
        }}
      >
        <DialogContent
          className="sm:max-w-3xl max-h-[85vh] overflow-y-auto"
          showCloseButton={false}
        >
          <DialogHeader className="relative pr-8">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>{po.poNumber}</DialogTitle>
              {isAutoPoNumber(po.poNumber) && (
                <Badge variant="outline">AUTO</Badge>
              )}
              <POStatusBadge status={po.status} />
            </div>
            <DialogDescription>Detail purchase order</DialogDescription>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute right-0 top-0"
                aria-label="Tutup detail"
              >
                <X size={16} aria-hidden="true" />
              </Button>
            </DialogClose>
          </DialogHeader>
          <div className="p-6 space-y-4">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Supplier</dt>
                <dd className="font-medium">{po.supplierName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total</dt>
                <dd className="font-medium tabular-nums">
                  {formatRupiah(po.totalAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tanggal Order</dt>
                <dd className="font-medium">
                  {formatDate(po.orderDate ?? po.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Estimasi Datang</dt>
                <dd className="font-medium">{formatDate(po.expectedDate)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Tanggal Diterima</dt>
                <dd className="font-medium">{formatDate(po.receivedDate)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Diterima</dt>
                <dd className="font-medium tabular-nums">
                  {totalReceived}/{totalOrdered}
                </dd>
              </div>
            </dl>
            <div>
              <h3 className="font-bold text-[var(--foreground)] mb-2">Items</h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama Part</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Harga</TableHead>
                    <TableHead className="text-right">Diterima</TableHead>
                    <TableHead className="text-right">Subtotal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {po.items?.length ? (
                    po.items.map((item) => {
                      const subtotal =
                        item.quantity * (Number(item.unitPrice) || 0);
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">
                            {item.partName || `Part #${item.sparePartId}`}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {item.modelName || '-'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.quantity}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatRupiah(item.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {item.receivedQty || 0}
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatRupiah(subtotal)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell
                        colSpan={6}
                        className="text-center text-muted-foreground"
                      >
                        Belum ada item.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell colSpan={5}>Total</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {formatRupiah(po.totalAmount)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </div>

            {po.notes && (
              <div className="border bg-muted/50 p-3 text-sm text-muted-foreground">
                {po.notes}
              </div>
            )}

            <DialogFooter>
              {isAdmin && po.status === 'DRAFT' && (
                <Link href={`/part-order/new?id=${po.id}`}>
                  <Button variant="secondary">
                    <Pencil size={14} aria-hidden="true" />
                    Edit
                  </Button>
                </Link>
              )}
              {primaryAction && (
                <Button
                  onClick={primaryAction.handler}
                  disabled={statusLoading}
                >
                  {statusLoading && (
                    <Loader2 className="animate-spin" size={14} />
                  )}
                  {primaryAction.label}
                </Button>
              )}
              {canReceive && (
                <Button
                  variant="secondary"
                  onClick={() => setShowReceiving(true)}
                  disabled={statusLoading}
                >
                  Terima Barang
                </Button>
              )}
              {canCancel && (
                <Button
                  variant="destructive"
                  onClick={() => setShowCancelConfirm(true)}
                  disabled={statusLoading}
                >
                  Batalkan
                </Button>
              )}
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>

      {showReceiving && po.items && (
        <POReceivingModal
          poId={po.id}
          items={po.items}
          onClose={() => setShowReceiving(false)}
          onSuccess={() => {
            loadPO();
            onRefresh();
          }}
        />
      )}

      <ConfirmDialog
        open={showCancelConfirm}
        onOpenChange={(open) => setShowCancelConfirm(open)}
        title="Batalkan PO?"
        description="PO yang dibatalkan tidak bisa dilanjutkan. Lanjutkan?"
        confirmLabel="Ya, Batalkan"
        variant="destructive"
        loading={statusLoading}
        onConfirm={() => handleStatusChange('CANCELLED')}
      />
    </>
  );
}
