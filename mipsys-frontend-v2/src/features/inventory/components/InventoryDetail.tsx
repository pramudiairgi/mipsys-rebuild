'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  DollarSign,
  Package,
  AlertTriangle,
  Tags,
  Loader2,
  Check,
  Truck,
  Repeat,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  InventoryPart,
  inventoryApi,
  categoryModelsApi,
  CategoryModel,
} from '../api/inventory-api';
import { suppliersApi, Supplier } from '@/src/features/suppliers/api/suppliers-api';
import { StockMovementHistory } from './StockMovementHistory';
import { useAuth } from '@/src/lib/auth-context';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { getApiErrorMessage } from '@/src/lib/api-error';
import { getStockStatus } from '../utils/stock-status';
import { cn } from '@/src/lib/utils';

interface InventoryDetailProps {
  part: InventoryPart;
  onClose: () => void;
  onSaved?: () => void;
}

export function InventoryDetail({
  part,
  onClose,
  onSaved,
}: InventoryDetailProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const [models, setModels] = useState<CategoryModel[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [universal, setUniversal] = useState(false);
  const [loadingCompat, setLoadingCompat] = useState(true);
  const [savingCompat, setSavingCompat] = useState(false);
  const [savingStockConfig, setSavingStockConfig] = useState(false);
  const [minStock, setMinStock] = useState<string>(
    String(part.minStock ?? 0),
  );
  const [reorderQty, setReorderQty] = useState<string>(
    part.reorderQty != null ? String(part.reorderQty) : '',
  );
  const [preferredSupplierId, setPreferredSupplierId] = useState<string>(
    part.preferredSupplierId ? String(part.preferredSupplierId) : '',
  );

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    (async () => {
      try {
        const [all, compat, supplierList] = await Promise.all([
          categoryModelsApi.getAll(),
          inventoryApi.getCompatibility(part.id),
          suppliersApi.getAll(),
        ]);
        if (cancelled) return;
        setModels(all);
        setSuppliers(supplierList);
        setSelected(compat.map((c) => c.id));
        setUniversal(!!part.isUniversal);
      } catch (error) {
        if (!cancelled) {
          toast.error(
            getApiErrorMessage(error, 'Gagal memuat data pendukung part'),
          );
        }
      } finally {
        if (!cancelled) setLoadingCompat(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, part.id, part.isUniversal]);

  const numericMinStock = Number(minStock);
  const activeMinStock =
    Number.isFinite(numericMinStock) && numericMinStock >= 0
      ? numericMinStock
      : Number(part.minStock ?? 0);
  const status = getStockStatus({ stock: part.stock, minStock: activeMinStock });
  const isCritical = status === 'empty';
  const isLow = status === 'low';
  const stockPercent =
    activeMinStock > 0
      ? Math.min((part.stock / activeMinStock) * 100, 100)
      : part.stock > 0
        ? 100
        : 0;
  const stockColor = isCritical
    ? 'bg-[var(--destructive)]'
    : isLow
      ? 'bg-amber-500'
      : 'bg-[var(--accent)]';
  const preferredSupplierName = preferredSupplierId
    ? (suppliers.find((s) => s.id === Number(preferredSupplierId))?.name ??
      `Supplier #${preferredSupplierId}`)
    : 'Default supplier';

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn(
          'bg-background rounded-xl shadow-2xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto border border-border/30',
          'motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-200',
        )}
      >
        <div className="p-6 border-b border-border flex justify-between items-start gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={cn(
                'p-2.5 rounded-xl shrink-0',
                isCritical
                  ? 'bg-[var(--destructive)]/10'
                  : isLow
                    ? 'bg-amber-500/10'
                    : 'bg-[var(--accent)]/10',
              )}
            >
              <Package
                size={18}
                className={cn(
                  isCritical
                    ? 'text-[var(--destructive)]'
                    : isLow
                      ? 'text-amber-400'
                      : 'text-[var(--accent)]',
                )}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[var(--foreground)] truncate">
                {part.partCode}
              </h2>
              <p className="text-sm text-[var(--muted-foreground)] truncate">
                {part.partName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--muted)]/50 transition-all shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Tutup detail"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex items-center gap-2 text-sm">
              <DollarSign
                size={14}
                className="text-[var(--muted-foreground)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                  Harga
                </p>
                <p className="font-semibold text-[var(--foreground)]">
                  Rp {Number(part.price).toLocaleString('id-ID')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Package
                size={14}
                className="text-[var(--muted-foreground)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                  Stok
                </p>
                <p className="font-semibold text-[var(--foreground)]">
                  {part.stock}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <AlertTriangle
                size={14}
                className="text-[var(--muted-foreground)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                  Min Stock
                </p>
                <p className="font-semibold text-[var(--foreground)]">
                  {activeMinStock}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Repeat
                size={14}
                className="text-[var(--muted-foreground)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                  Qty Reorder
                </p>
                <p className="font-semibold text-[var(--foreground)]">
                  {reorderQty.trim() === '' ? 'Default global' : reorderQty}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Truck
                size={14}
                className="text-[var(--muted-foreground)] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                  Supplier Utama
                </p>
                <p className="font-semibold text-[var(--foreground)] truncate">
                  {preferredSupplierName}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-[var(--muted-foreground)]">
              <span className="font-bold uppercase tracking-wider">
                Stok vs Min Stock
              </span>
              <span className="font-mono font-bold">
                {part.stock} / {activeMinStock}
              </span>
            </div>
            <div className="w-full h-4 bg-[var(--muted)] rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all motion-safe:duration-500 motion-safe:ease-out rounded-full',
                  stockColor,
                  isCritical && 'motion-safe:animate-pulse',
                )}
                style={{ width: `${Math.max(stockPercent, 2)}%` }}
              />
            </div>
            {isCritical && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--destructive)] font-bold mt-1">
                <AlertTriangle size={12} aria-hidden="true" />
                <span>EMPTY — Stok habis, auto-PO dibuat saat stok habis</span>
              </div>
            )}
            {isLow && (
              <div className="flex items-center gap-1.5 text-xs text-amber-400 font-bold mt-1">
                <AlertTriangle size={12} aria-hidden="true" />
                <span>LOW — Stok menipis di bawah min stock</span>
              </div>
            )}
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-border/30 p-4 space-y-3">
              <h3 className="font-bold text-[var(--foreground)] flex items-center gap-2 text-sm">
                <Package size={14} aria-hidden="true" /> Pengaturan Stok &
                Supplier
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="detail-min-stock">Min Stock</Label>
                  <Input
                    id="detail-min-stock"
                    type="number"
                    min={0}
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="h-10 rounded-xl border-border/30 bg-[var(--muted)]/40 font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="detail-reorder-qty">Qty Reorder</Label>
                  <Input
                    id="detail-reorder-qty"
                    type="number"
                    min={1}
                    placeholder="Default global"
                    value={reorderQty}
                    onChange={(e) => setReorderQty(e.target.value)}
                    className="h-10 rounded-xl border-border/30 bg-[var(--muted)]/40 font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="detail-preferred-supplier">
                    Supplier Utama
                  </Label>
                  <select
                    id="detail-preferred-supplier"
                    value={preferredSupplierId}
                    onChange={(e) => setPreferredSupplierId(e.target.value)}
                    className="w-full h-10 rounded-xl border border-border/30 bg-[var(--muted)]/40 px-3 text-sm font-bold text-[var(--foreground)] outline-none focus:border-primary"
                  >
                    <option value="">Ikuti default supplier</option>
                    {suppliers
                      .filter(
                        (s) =>
                          s.isActive || s.id === part.preferredSupplierId,
                      )
                      .map((s) => (
                        <option key={s.id} value={String(s.id)}>
                          {s.name}
                          {s.isDefault ? ' (Default)' : ''}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <Button
                type="button"
                disabled={savingStockConfig}
                onClick={async () => {
                  const parsedMinStock = Number(minStock);
                  if (
                    !Number.isInteger(parsedMinStock) ||
                    parsedMinStock < 0
                  ) {
                    toast.error('Min stock harus bilangan bulat >= 0');
                    return;
                  }
                  const parsedReorder =
                    reorderQty.trim() === '' ? null : Number(reorderQty);
                  if (
                    parsedReorder !== null &&
                    (!Number.isInteger(parsedReorder) || parsedReorder < 1)
                  ) {
                    toast.error('Qty reorder harus bilangan bulat >= 1');
                    return;
                  }
                  setSavingStockConfig(true);
                  try {
                    await inventoryApi.updatePart(part.id, {
                      minStock: parsedMinStock,
                      reorderQty: parsedReorder,
                      preferredSupplierId: preferredSupplierId
                        ? Number(preferredSupplierId)
                        : null,
                    });
                    toast.success('Pengaturan stok & supplier tersimpan');
                    onSaved?.();
                  } catch (err: unknown) {
                    toast.error(
                      getApiErrorMessage(
                        err,
                        'Gagal menyimpan pengaturan stok & supplier',
                      ),
                    );
                  } finally {
                    setSavingStockConfig(false);
                  }
                }}
                className="h-10 rounded-xl text-xs font-black uppercase gap-2"
              >
                {savingStockConfig ? (
                  <Loader2
                    size={14}
                    className="motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Check size={14} aria-hidden="true" />
                )}
                Simpan Pengaturan
              </Button>
            </div>
          )}

          {isAdmin && (
            <div className="rounded-xl border border-border/30 p-4 space-y-3">
              <h3 className="font-bold text-[var(--foreground)] flex items-center gap-2 text-sm">
                <Tags size={14} aria-hidden="true" /> Kompatibilitas Model
              </h3>
              {loadingCompat ? (
                <p className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                  <Loader2
                    size={14}
                    className="motion-safe:animate-spin"
                    aria-hidden="true"
                  />{' '}
                  Memuat…
                </p>
              ) : (
                <>
                  <label className="flex items-center gap-2 text-sm font-bold text-[var(--foreground)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={universal}
                      onChange={(e) => setUniversal(e.target.checked)}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    Universal (cocok semua model)
                  </label>
                  {!universal && (
                    <div className="grid grid-cols-1 gap-1.5 max-h-44 overflow-y-auto">
                      {models.map((m) => (
                        <label
                          key={m.id}
                          className="flex items-center gap-2 text-sm text-[var(--foreground)] cursor-pointer rounded-lg px-2 py-1.5 hover:bg-[var(--muted)]/50"
                        >
                          <input
                            type="checkbox"
                            checked={selected.includes(m.id)}
                            onChange={(e) =>
                              setSelected((prev) =>
                                e.target.checked
                                  ? [...prev, m.id]
                                  : prev.filter((id) => id !== m.id),
                              )
                            }
                            className="h-4 w-4 accent-[var(--primary)]"
                          />
                          <span className="font-medium">{m.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <Button
                    type="button"
                    disabled={savingCompat}
                    onClick={async () => {
                      setSavingCompat(true);
                      try {
                        await inventoryApi.updatePart(part.id, {
                          isUniversal: universal,
                          compatibleModelIds: universal ? [] : selected,
                        });
                        toast.success('Kompatibilitas tersimpan');
                        onSaved?.();
                      } catch (err: unknown) {
                        toast.error(
                          getApiErrorMessage(
                            err,
                            'Gagal menyimpan kompatibilitas',
                          ),
                        );
                      } finally {
                        setSavingCompat(false);
                      }
                    }}
                    className="h-10 rounded-xl text-xs font-black uppercase gap-2"
                  >
                    {savingCompat ? (
                      <Loader2
                        size={14}
                        className="motion-safe:animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Check size={14} aria-hidden="true" />
                    )}
                    Simpan Kompatibilitas
                  </Button>
                </>
              )}
            </div>
          )}

          <div>
            <h3 className="font-bold text-[var(--foreground)] mb-3">
              Riwayat Pergerakan Stok
            </h3>
            <StockMovementHistory partId={part.id} />
          </div>
        </div>
      </div>
    </div>
  );
}
