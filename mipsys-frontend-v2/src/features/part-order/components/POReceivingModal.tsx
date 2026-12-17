'use client';

import { useState } from 'react';
import { poApi } from '../api/po-api';
import type { PurchaseOrderItem } from '../types';
import { useAuth } from '@/src/lib/auth-context';
import { toast } from 'react-hot-toast';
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
import { Loader2, X } from 'lucide-react';
import { Label } from '@/src/components/ui/label';
import { Input } from '@/src/components/ui/input';

interface POReceivingModalProps {
  poId: number;
  items: PurchaseOrderItem[];
  onClose: () => void;
  onSuccess: () => void;
}

export function POReceivingModal({
  poId,
  items,
  onClose,
  onSuccess,
}: POReceivingModalProps) {
  const { user } = useAuth();
  const [receivedQtys, setReceivedQtys] = useState<Record<number, number>>(() =>
    Object.fromEntries(
      items.map((item) => [item.id!, item.quantity - (item.receivedQty || 0)]),
    ),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    setIsSubmitting(true);
    try {
      // Backend menolak receivedQty < 1: kirim hanya baris yang diterima (> 0).
      const payload = items
        .map((item) => ({
          poItemId: item.id!,
          receivedQty: receivedQtys[item.id!] || 0,
        }))
        .filter((row) => row.receivedQty > 0);

      if (payload.length === 0) {
        toast.error('Isi jumlah terima minimal 1 pada salah satu baris.');
        return;
      }

      await poApi.receivePO(poId, payload, user?.staffId);
      toast.success('Penerimaan barang berhasil dicatat');
      onSuccess();
      onClose();
    } catch (err) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Gagal mencatat penerimaan';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent
        className="sm:max-w-2xl max-h-[85vh] overflow-y-auto z-[60]"
        showCloseButton={false}
      >
        <DialogHeader className="relative pr-8">
          <DialogTitle>Konfirmasi Penerimaan Barang</DialogTitle>
          <DialogDescription>
            Masukkan jumlah barang yang diterima untuk setiap item.
          </DialogDescription>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute right-0 top-0"
              aria-label="Tutup penerimaan barang"
            >
              <X size={16} aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>
        <div className="space-y-3">
          {items.map((item) => {
            const remaining = item.quantity - (item.receivedQty || 0);
            const inputId = `received-qty-${item.id}`;

            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 border bg-muted/30 p-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium">
                    {item.partName || `Part #${item.sparePartId}`}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Order: {item.quantity} | Sudah diterima:{' '}
                    {item.receivedQty || 0} | Sisa: {remaining}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Label htmlFor={inputId} className="text-muted-foreground">
                    Terima
                  </Label>
                  <Input
                    id={inputId}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={remaining}
                    value={receivedQtys[item.id!] || 0}
                    disabled={isSubmitting || remaining <= 0}
                    onChange={(e) =>
                      setReceivedQtys((prev) => ({
                        ...prev,
                        [item.id!]: Math.max(
                          0,
                          Math.min(
                            remaining,
                            parseInt(e.target.value, 10) || 0,
                          ),
                        ),
                      }))
                    }
                    className="w-20 text-center tabular-nums"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" size={14} />}
            {isSubmitting ? 'Memproses...' : 'Konfirmasi'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
