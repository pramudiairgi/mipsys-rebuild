'use client';

import React, { useReducer, useEffect, useCallback, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ShieldCheck,
  CheckCircle2,
  Ban,
  RefreshCw,
  FileDown,
  FileText,
  ArrowLeft,
  Edit3,
  X,
  Loader2,
  Activity,
  DoorClosed,
  Pencil,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  useServiceRequest,
  type ServiceRequestDetail,
} from '../hooks/useServiceRequest';
import { useAuth } from '@/src/lib/auth-context';
import { DiagnosisModal } from '@/src/components/layout/DiagnosisModal';
import { ApproveQuoteModal } from '@/src/components/layout/ApproveQuoteModal';
import { srApi } from '../api/sr-api';
import { financeApi } from '../../finance/api/finance-api';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { ConfirmDialog } from '@/src/components/ui/confirm-dialog';
import { ClientProfile } from './ClientProfile';
import { ProblemDescription } from './ProblemDescription';
import { RepairTimeline } from './RepairTimeline';
import { PartsUsedList } from './PartsUsedList';
import { SrActivityLog } from './SrActivityLog';
import { SrStatusBadge } from './SrStatusBadge';
import { useOrderParts } from '../hooks/useOrderParts';
import { SubstitutePartPanel } from './SubstitutePartPanel';
import { extractApiError, isQuoteStaleError } from '@/src/lib/api-error';
import { cn } from '@/src/lib/utils';
import { formatAgeDays, getSlaBadgeClass } from '../utils/sr-status';

type DetailState = {
  isEditing: boolean;
  originalData: ServiceRequestDetail | null;
  showDiagnosis: boolean;
  showQuote: boolean;
  showPrintQuote: boolean;
  isApproving: boolean;
  showCancelConfirm: boolean;
  showCloseConfirm: boolean;
  showApproveConfirm: boolean;
  isCancelling: boolean;
  isClosing: boolean;
  isRetryingStock: boolean;
  isDoneProcessing: boolean;
  hasInvoice: boolean;
  isCreatingInvoice: boolean;
  isSaving: boolean;
};

type DetailAction =
  | {
    type: 'TOGGLE_EDIT';
    payload: { editing: boolean; original?: ServiceRequestDetail | null };
  }
  | { type: 'SET_HAS_INVOICE'; payload: boolean }
  | { type: 'SET_ORIGINAL'; payload: ServiceRequestDetail | null }
  | { type: 'showDiagnosis'; payload: boolean }
  | { type: 'showQuote'; payload: boolean }
  | { type: 'showPrintQuote'; payload: boolean }
  | { type: 'isApproving'; payload: boolean }
  | { type: 'showCancelConfirm'; payload: boolean }
  | { type: 'showCloseConfirm'; payload: boolean }
  | { type: 'showApproveConfirm'; payload: boolean }
  | { type: 'isCancelling'; payload: boolean }
  | { type: 'isClosing'; payload: boolean }
  | { type: 'isRetryingStock'; payload: boolean }
  | { type: 'isDoneProcessing'; payload: boolean }
  | { type: 'isCreatingInvoice'; payload: boolean }
  | { type: 'isSaving'; payload: boolean };

function detailReducer(state: DetailState, action: DetailAction): DetailState {
  switch (action.type) {
    case 'TOGGLE_EDIT':
      return {
        ...state,
        isEditing: action.payload.editing,
        originalData: action.payload.original ?? state.originalData,
      };
    case 'SET_HAS_INVOICE':
      return { ...state, hasInvoice: action.payload };
    case 'SET_ORIGINAL':
      return { ...state, originalData: action.payload };
    default:
      return { ...state, [action.type]: action.payload };
  }
}

const INITIAL_STATE: DetailState = {
  isEditing: false,
  originalData: null,
  showDiagnosis: false,
  showQuote: false,
  showPrintQuote: false,
  isApproving: false,
  showCancelConfirm: false,
  showCloseConfirm: false,
  showApproveConfirm: false,
  isCancelling: false,
  isClosing: false,
  isRetryingStock: false,
  isDoneProcessing: false,
  hasInvoice: false,
  isCreatingInvoice: false,
  isSaving: false,
};

const ServiceRequestDetail = () => {
  const params = useParams();
  const ticketNumber = params.id as string;
  const { data, setData, isLoading, refetch, refreshKey } =
    useServiceRequest(ticketNumber);
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isTechnician =
    user?.role === 'TECHNICIAN' || user?.role === 'SUPER_ADMIN';
  const [state, dispatch] = useReducer(detailReducer, INITIAL_STATE);
  // Menandai bahwa komposisi offer berubah setelah being saved, so approval is blocked.
  const [quoteStale, setQuoteStale] = useState(false);
  const {
    parts,
    totalFee,
    isLoading: partsLoading,
    refetch: refetchParts,
  } = useOrderParts(data?.id ?? null);

  const hasUnsavedChanges = state.isEditing;

  useEffect(() => {
    if (data)
      dispatch({ type: 'SET_HAS_INVOICE', payload: data.hasInvoice ?? false });
  }, [data]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const hasSavedQuote =
    data &&
    (parseFloat(data.serviceFee || '0') > 0 ||
      parseFloat(data.partFee || '0') > 0);

  const handleEditToggle = () => {
    if (!state.isEditing) {
      if (data) dispatch({ type: 'SET_ORIGINAL', payload: { ...data } });
    } else if (state.originalData) {
      setData(state.originalData);
    }
    dispatch({ type: 'TOGGLE_EDIT', payload: { editing: !state.isEditing } });
  };

  const handleFieldChange = useCallback(
    (field: string, value: string) => {
      setData((prev) => (prev ? { ...prev, [field]: value } : prev));
    },
    [setData],
  );

  async function handleSaveChanges() {
    if (!ticketNumber || !data) return;
    dispatch({ type: 'isSaving', payload: true });
    try {
      await srApi.updateEntry(ticketNumber, {
        customerName: data.customerName,
        phone: data.phone,
        address: data.address,
        modelName: data.modelName,
        serialNumber: data.serialNumber,
        problemDescription: data.problemDescription,
      });
      toast.success('Perubahan berhasil disimpan');
      dispatch({ type: 'TOGGLE_EDIT', payload: { editing: false } });
      refetch();
    } catch (error) {
      toast.error(
        extractApiError(error, 'Gagal menyimpan perubahan'),
      );
      if (state.originalData) setData(state.originalData);
    } finally {
      dispatch({ type: 'isSaving', payload: false });
    }
  }

  async function handleApproveQuote() {
    if (!ticketNumber) return;
    dispatch({ type: 'isApproving', payload: true });
    try {
      const result = await srApi.approveQuote(ticketNumber, {
        performedBy: user?.staffId,
      });

      if (result.allInStock) {
        toast.success(
          `Penawaran disetujui. Status → SERVICE. ${result.partsProcessed} part dipotong dari stok.`,
        );
      } else {
        toast.success(
          'Penawaran disetujui. Beberapa part tidak tersedia. Status → AWAITING_PARTS.',
        );
      }
      await refetch();
    } catch (error) {
      const message = extractApiError(error, 'Gagal menyetujui penawaran');
      if (isQuoteStaleError(error)) {
        // Persetujuan customer sudah basi:Composition offer must be updated and re-issued.
        setQuoteStale(true);
        toast.error(
          `${message} Buka Penawaran untuk menyimpan & mencetak ulang.`,
          { duration: 8000 },
        );
      } else {
        setQuoteStale(false);
        toast.error(message);
      }
    } finally {
      dispatch({ type: 'isApproving', payload: false });
      dispatch({ type: 'showApproveConfirm', payload: false });
    }
  }

  async function handleCancelQuote() {
    if (!ticketNumber) return;
    dispatch({ type: 'isCancelling', payload: true });
    try {
      await srApi.cancelQuote(ticketNumber, { performedBy: user?.staffId });
      toast.success('Tiket dibatalkan.');
      await refetch();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal membatalkan tiket';
      toast.error(message);
    } finally {
      dispatch({ type: 'isCancelling', payload: false });
      dispatch({ type: 'showCancelConfirm', payload: false });
    }
  }

  async function handleCloseTicket() {
    if (!ticketNumber) return;
    dispatch({ type: 'isClosing', payload: true });
    try {
      await srApi.closeTicket(ticketNumber, { performedBy: user?.staffId });
      toast.success('Tiket ditutup.');
      await refetch();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menutup tiket';
      toast.error(message);
    } finally {
      dispatch({ type: 'isClosing', payload: false });
      dispatch({ type: 'showCloseConfirm', payload: false });
    }
  }

  async function handleRetryStock() {
    if (!ticketNumber) return;
    dispatch({ type: 'isRetryingStock', payload: true });
    try {
      const result = await srApi.retryAwaitingParts(ticketNumber, {
        performedBy: user?.staffId,
      });

      if (result.available) {
        toast.success(
          `Stok tersedia! ${result.partsProcessed} part dipotong. Status → SERVICE`,
        );
      } else {
        toast.error('Stok masih belum mencukupi. PO perlu dilanjutkan.');
      }
      await refetch();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal cek ulang stok';
      toast.error(message);
    } finally {
      dispatch({ type: 'isRetryingStock', payload: false });
    }
  }

  async function handleMarkDone() {
    if (!ticketNumber) return;
    dispatch({ type: 'isDoneProcessing', payload: true });
    try {
      const res = await srApi.diagnose(ticketNumber, {
        newStatus: 'DONE',
        parts: [],
        performedBy: user?.staffId,
      });
      toast.success('Service selesai!');
      if (res.invoice) {
        dispatch({ type: 'SET_HAS_INVOICE', payload: true });
        toast.success(
          <div className="flex items-center gap-2">
            <span>Invoice berhasil dibuat: </span>
            <Link
              href={`/finance?search=${encodeURIComponent(res.invoice.invoiceNumber)}`}
              className="underline font-bold"
            >
              {res.invoice.invoiceNumber}
            </Link>
          </div>,
          { duration: 5000 },
        );
      } else if (res.existingInvoice) {
        dispatch({ type: 'SET_HAS_INVOICE', payload: true });
        const existing = res.existingInvoice;
        toast.success(
          <div className="flex items-center gap-2">
            <span>
              Invoice tiket ini sudah ada
              {existing.status ? ` (${existing.status})` : ''}:
            </span>
            <Link
              href={`/finance?search=${encodeURIComponent(existing.invoiceNumber)}`}
              className="underline font-bold"
            >
              {existing.invoiceNumber}
            </Link>
          </div>,
          { duration: 6000 },
        );
      } else if (res.invoiceWarning) {
        toast.error(res.invoiceWarning, { duration: 8000 });
      }
      await refetch();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menyelesaikan service';
      toast.error(message);
    } finally {
      dispatch({ type: 'isDoneProcessing', payload: false });
    }
  }

  async function handleCreateInvoice() {
    if (!ticketNumber) return;
    dispatch({ type: 'isCreatingInvoice', payload: true });
    try {
      const result = await financeApi.generateFromSR(ticketNumber);
      toast.success(
        <div className="flex items-center gap-2">
          <span>Invoice berhasil dibuat: </span>
          <Link
            href={`/finance?search=${encodeURIComponent(result.invoiceNumber)}`}
            className="underline font-bold"
          >
            {result.invoiceNumber}
          </Link>
        </div>,
        { duration: 5000 },
      );
      dispatch({ type: 'SET_HAS_INVOICE', payload: true });
      await refetch();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal membuat invoice';
      toast.error(message);
    } finally {
      dispatch({ type: 'isCreatingInvoice', payload: false });
    }
  }

  if (isLoading || !data) return <LoadingState />;

  return (
    <main className="min-h-screen planner-bg text-[var(--foreground)] font-sans selection:bg-[var(--primary)]/20">
      <div className="max-w-7xl mx-auto p-6 md:p-8">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div className="space-y-2">
            <Link
              href="/service-request"
              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
            >
              <ArrowLeft size={12} aria-hidden="true" /> Back to Dashboard
            </Link>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl md:text-2xl font-black text-[var(--foreground)] tracking-tighter leading-none">
                {ticketNumber}
              </h1>
              <Badge
                variant="outline"
                className="bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30 text-[10px] px-2.5 py-0.5"
              >
                {data.serviceType || 'NON_WARRANTY'}
              </Badge>
              <span className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-widest">
                ENTRY: {new Date(data.incomingDate).toLocaleDateString('id-ID')}
              </span>
              <Badge
                variant="outline"
                className={cn(
                  'text-[10px] px-2.5 py-0.5 tabular-nums',
                  getSlaBadgeClass(data.slaLevel ?? null),
                )}
                title="Umur tiket dan lama di status saat ini"
              >
                Umur {formatAgeDays(data.ageDays)}
                {data.statusAgeDays !== null &&
                  data.statusAgeDays !== undefined
                  ? ` • ${data.statusAgeDays} hari ${data.slaLevel === 'critical'
                    ? ' (Kritis)'
                    : data.slaLevel === 'warning'
                      ? ' (Perlu Perhatian)'
                      : ''
                  }`
                  : ''}
              </Badge>
            </div>
          </div>

          {isAdmin && !state.isEditing && (
            <Button
              variant="outline"
              size="lg"
              onClick={handleEditToggle}
              className="gap-2 px-6 h-11 rounded-xl text-[10px] font-black tracking-widest shrink-0"
            >
              <Edit3 size={14} aria-hidden="true" /> EDIT TICKET
            </Button>
          )}
          {isAdmin && state.isEditing && (
            <div className="flex gap-3 shrink-0">
              <Button
                variant="secondary"
                size="lg"
                onClick={handleEditToggle}
                className="gap-2 px-6 h-11 rounded-xl text-[10px] font-black tracking-widest border-2"
              >
                <X size={14} aria-hidden="true" /> CANCEL
              </Button>
              <Button
                size="lg"
                onClick={handleSaveChanges}
                disabled={state.isSaving}
                className="gap-2 px-6 h-11 rounded-xl text-[10px] font-black tracking-widest bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary)]/90"
              >
                {state.isSaving ? 'MENYIMPAN…' : 'SAVE'}
              </Button>
            </div>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-6">
            <ClientProfile
              customerName={data.customerName}
              phone={data.phone}
              address={data.address}
              isEditing={state.isEditing}
              onChange={handleFieldChange}
            />

            <ProblemDescription
              value={data.problemDescription}
              isEditing={state.isEditing}
              onChange={(v) => handleFieldChange('problemDescription', v)}
            />

            <div className="bg-[var(--card)] rounded-2xl border border-border/10 p-6">
              <RepairTimeline
                statusService={data.statusService}
                incomingDate={data.incomingDate}
                checkDate={data.checkDate}
                spDate={data.spDate}
                approveDate={data.approveDate}
                readyDate={data.readyDate}
                closeDate={data.closeDate}
              />
            </div>

            <div className="bg-[var(--card)] rounded-2xl border border-border/10 p-6">
              <PartsUsedList
                parts={parts}
                totalFee={totalFee}
                isLoading={partsLoading}
              />
              {isAdmin && data?.id && (
                <div className="mt-4">
                  <SubstitutePartPanel
                    serviceRequestId={data.id}
                    modelName={data.modelName ?? ''}
                    onAdded={refetchParts}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-4">
            <aside className="sticky top-10 space-y-4">
              <Card className="!p-5">
                <CardContent className="space-y-4 !p-0">
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-[var(--primary)]/10 flex items-center justify-center text-[var(--primary)] shrink-0">
                      <ShieldCheck
                        size={24}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-[var(--muted-foreground)] uppercase tracking-widest mb-0.5">
                        Status
                      </p>
                      <SrStatusBadge
                        status={data.statusService}
                        className="text-sm italic tracking-tighter px-3 py-1 h-auto"
                      />
                    </div>
                  </div>
                </CardContent>

                <div className="border-t border-border/10 !mx-0 my-4" />

                <CardContent className="space-y-3 !p-0">
                  {(data.statusService === 'WAITING_CHECK' ||
                    data.statusService === 'CHECK') && (
                      <>
                        {isTechnician && (
                          <Button
                            className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                            onClick={() =>
                              dispatch({ type: 'showDiagnosis', payload: true })
                            }
                          >
                            DIAGNOSA & UPDATE STATUS
                          </Button>
                        )}
                        {isAdmin && (
                          <Button
                            variant="destructive"
                            className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2"
                            onClick={() =>
                              dispatch({
                                type: 'showCancelConfirm',
                                payload: true,
                              })
                            }
                          >
                            <Ban size={14} aria-hidden="true" /> BATALKAN
                          </Button>
                        )}
                      </>
                    )}

                  {data.statusService === 'WAITING_APPROVE' && (
                    <>
                      {isTechnician && (
                        <Button
                          className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                          onClick={() =>
                            dispatch({ type: 'showDiagnosis', payload: true })
                          }
                        >
                          TAMBAH PART
                        </Button>
                      )}

                      {!hasSavedQuote ? (
                        isAdmin ? (
                          <Button
                            variant="default"
                            className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                            onClick={() =>
                              dispatch({ type: 'showQuote', payload: true })
                            }
                          >
                            <FileText size={14} aria-hidden="true" /> BUAT
                            PENAWARAN
                          </Button>
                        ) : (
                          <p className="text-[10px] font-bold text-muted-foreground text-center py-2 border border-dashed rounded-xl">
                            Menunggu admin buat penawaran
                          </p>
                        )
                      ) : (
                        <>
                          <div className="p-2.5 rounded-xl bg-[var(--primary)]/10 border-2 border-[var(--primary)]/30">
                            <p className="text-[10px] font-black text-[var(--primary)] text-center">
                              Penawaran sudah dibuat
                            </p>
                          </div>
                          {isAdmin && (
                            <Button
                              variant="outline"
                              className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 border-amber-500/50 text-amber-600 hover:bg-amber-500/10"
                              onClick={() =>
                                dispatch({ type: 'showQuote', payload: true })
                              }
                            >
                              <Pencil size={14} aria-hidden="true" /> EDIT
                              PENAWARAN
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 border-[var(--primary)]/50 text-[var(--primary)] hover:bg-[var(--primary)]/10"
                            onClick={() =>
                              dispatch({
                                type: 'showPrintQuote',
                                payload: true,
                              })
                            }
                          >
                            <FileText size={14} aria-hidden="true" /> CETAK
                            PENAWARAN
                          </Button>
                          {isAdmin && quoteStale && (
                            <div className="w-full rounded-xl border border-amber-500/50 bg-amber-500/10 p-3 space-y-2">
                              <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">
                                Penawaran perlu diperbarui
                              </p>
                              <p className="text-[11px] text-[var(--foreground)]/80">
                                Komposisi part berubah setelah penawaran
                                disimpan, sehingga persetujuan customer tidak
                                lagi sesuai. Simpan dan cetak ulang penawaran
                                sebelum menyetujui.
                              </p>
                              <Button
                                className="w-full h-10 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-amber-600 text-white hover:bg-amber-700"
                                onClick={() => {
                                  setQuoteStale(false);
                                  dispatch({
                                    type: 'showQuote',
                                    payload: true,
                                  });
                                }}
                              >
                                <FileText size={14} aria-hidden="true" />
                                Simpan &amp; Cetak Ulang Penawaran
                              </Button>
                            </div>
                          )}
                          {isAdmin && (
                            <Button
                              className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                              onClick={() =>
                                dispatch({
                                  type: 'showApproveConfirm',
                                  payload: true,
                                })
                              }
                              disabled={state.isApproving}
                            >
                              {state.isApproving ? (
                                <Loader2
                                  className="motion-safe:animate-spin"
                                  size={14}
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCircle2 size={14} aria-hidden="true" />
                              )}
                              SETUJUI
                            </Button>
                          )}
                          {isAdmin && (
                            <Button
                              variant="destructive"
                              className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2"
                              onClick={() =>
                                dispatch({
                                  type: 'showCancelConfirm',
                                  payload: true,
                                })
                              }
                              disabled={state.isCancelling}
                            >
                              {state.isCancelling ? (
                                <Loader2
                                  className="motion-safe:animate-spin"
                                  size={14}
                                  aria-hidden="true"
                                />
                              ) : (
                                <Ban size={14} aria-hidden="true" />
                              )}
                              BATALKAN
                            </Button>
                          )}
                        </>
                      )}
                    </>
                  )}

                  {isTechnician && data.statusService === 'SERVICE' && (
                    <div className="space-y-3">
                      <Button
                        className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                        onClick={() =>
                          dispatch({ type: 'showDiagnosis', payload: true })
                        }
                      >
                        <Pencil size={14} aria-hidden="true" />
                        UBAH / TAMBAH PART
                      </Button>
                      <Button
                        className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                        onClick={handleMarkDone}
                        disabled={state.isDoneProcessing}
                      >
                        {state.isDoneProcessing ? (
                          <Loader2
                            className="motion-safe:animate-spin"
                            size={14}
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckCircle2 size={14} aria-hidden="true" />
                        )}
                        SELESAIKAN
                      </Button>
                    </div>
                  )}

                  {isAdmin && data.statusService === 'AWAITING_PARTS' && (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-amber-500/10 border-2 border-amber-500/30 text-center">
                        <p className="text-[10px] font-bold text-amber-400">
                          Menunggu Part — PO sedang diproses
                        </p>
                      </div>
                      <Button
                        className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                        onClick={handleRetryStock}
                        disabled={state.isRetryingStock}
                      >
                        {state.isRetryingStock ? (
                          <Loader2
                            className="motion-safe:animate-spin"
                            size={14}
                            aria-hidden="true"
                          />
                        ) : (
                          <RefreshCw size={14} aria-hidden="true" />
                        )}
                        CEK ULANG STOK
                      </Button>
                    </div>
                  )}

                  {isAdmin &&
                    data.statusService === 'DONE' &&
                    !state.hasInvoice && (
                      <Button
                        className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                        onClick={handleCreateInvoice}
                        disabled={state.isCreatingInvoice}
                      >
                        {state.isCreatingInvoice ? (
                          <Loader2
                            className="motion-safe:animate-spin"
                            size={14}
                            aria-hidden="true"
                          />
                        ) : (
                          <FileDown size={14} aria-hidden="true" />
                        )}
                        BUAT INVOICE
                      </Button>
                    )}

                  {isAdmin &&
                    data.statusService === 'DONE' &&
                    state.hasInvoice && (
                      <Link
                        href={`/finance?search=${encodeURIComponent(ticketNumber)}`}
                      >
                        <Button className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25">
                          <FileText size={14} aria-hidden="true" /> LIHAT
                          INVOICE
                        </Button>
                      </Link>
                    )}

                  {isAdmin &&
                    (data.statusService === 'CANCEL' ||
                      (data.statusService === 'DONE' &&
                        (data.hasInvoicePaid ?? false))) && (
                      <Button
                        className="w-full h-12 rounded-xl text-[10px] font-black tracking-widest gap-2 bg-[var(--primary)]/15 text-[var(--primary)] hover:bg-[var(--primary)]/25"
                        onClick={() =>
                          dispatch({ type: 'showCloseConfirm', payload: true })
                        }
                        disabled={state.isClosing}
                      >
                        {state.isClosing ? (
                          <Loader2
                            className="motion-safe:animate-spin"
                            size={14}
                            aria-hidden="true"
                          />
                        ) : (
                          <DoorClosed size={14} aria-hidden="true" />
                        )}
                        TUTUP TIKET
                      </Button>
                    )}
                </CardContent>

                <div className="border-t border-border/10 !mx-0 my-4" />

                <CardContent className="!p-0 space-y-3">
                  <p className="micro-label text-[var(--muted-foreground)]">
                    💰 Fee Summary
                  </p>
                  <div className="space-y-2">
                    <div className="flex justify-between items-center py-1.5">
                      <span className="text-xs text-[var(--muted-foreground)]">
                        Service Fee
                      </span>
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        Rp{' '}
                        {parseFloat(data.serviceFee || '0').toLocaleString(
                          'id-ID',
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1.5">
                      <span className="text-xs text-[var(--muted-foreground)]">
                        Parts Fee
                      </span>
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        Rp{' '}
                        {parseFloat(data.partFee || '0').toLocaleString(
                          'id-ID',
                        )}
                      </span>
                    </div>
                    <div className="border-t border-border/10 pt-2 flex justify-between items-center">
                      <span className="text-xs font-bold text-[var(--primary)]">
                        Total
                      </span>
                      <span className="text-base font-black text-[var(--primary)]">
                        Rp{' '}
                        {(
                          parseFloat(data.serviceFee || '0') +
                          parseFloat(data.partFee || '0')
                        ).toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                </CardContent>

                <div className="border-t border-border/10 !mx-0 my-4" />

                <CardContent className="!p-0 space-y-3">
                  <p className="micro-label text-[var(--muted-foreground)]">
                    📋 Unit Specification
                  </p>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center py-1.5 border-b border-border/10">
                      <span className="text-xs text-[var(--muted-foreground)]">
                        Model
                      </span>
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        {data.modelName || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between items-center py-1.5">
                      <span className="text-xs text-[var(--muted-foreground)]">
                        S/N
                      </span>
                      <span className="text-sm font-bold text-[var(--foreground)]">
                        {data.serialNumber || '-'}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <SrActivityLog
                ticketNumber={ticketNumber}
                refreshKey={refreshKey}
              />

              <div className="flex items-center gap-2 text-[var(--muted-foreground)] px-2">
                <Activity size={12} aria-hidden="true" />
                <p className="text-[8px] font-bold uppercase tracking-luxury">
                  MIPSYS Enterprise AAA Standard
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      {state.showDiagnosis && (
        <DiagnosisModal
          ticketNumber={ticketNumber}
          serviceRequestId={data?.id ?? null}
          isOpen={state.showDiagnosis}
          onClose={() => dispatch({ type: 'showDiagnosis', payload: false })}
          onSuccess={() => {
            refetch();
          }}
          currentStatus={data?.statusService}
        />
      )}

      {state.showQuote && (
        <ApproveQuoteModal
          ticketNumber={ticketNumber}
          serviceRequestId={data?.id ?? null}
          isOpen={state.showQuote}
          onClose={() => dispatch({ type: 'showQuote', payload: false })}
          onSuccess={() => {
            setQuoteStale(false);
            refetch();
          }}
          initialServiceFee={hasSavedQuote ? data?.serviceFee : undefined}
          initialPartFee={hasSavedQuote ? data?.partFee : undefined}
          forceForm={!!hasSavedQuote}
        />
      )}

      {state.showPrintQuote && hasSavedQuote && (
        <ApproveQuoteModal
          ticketNumber={ticketNumber}
          serviceRequestId={data?.id ?? null}
          isOpen={state.showPrintQuote}
          onClose={() => dispatch({ type: 'showPrintQuote', payload: false })}
          onSuccess={() => {
            refetch();
          }}
          initialServiceFee={data?.serviceFee}
          initialPartFee={data?.partFee}
        />
      )}

      <ConfirmDialog
        open={state.showApproveConfirm}
        onOpenChange={(v) =>
          dispatch({ type: 'showApproveConfirm', payload: v })
        }
        title="Setujui Penawaran?"
        description="Yakin ingin menyetujui penawaran ini? Status tiket akan berubah menjadi SERVICE atau AWAITING_PARTS."
        confirmLabel="Ya, Setujui"
        variant="default"
        loading={state.isApproving}
        onConfirm={handleApproveQuote}
      />
      <ConfirmDialog
        open={state.showCloseConfirm}
        onOpenChange={(v) => dispatch({ type: 'showCloseConfirm', payload: v })}
        title="Tutup Tiket?"
        description="Yakin ingin menutup tiket ini? Tindakan ini menandai bahwa unit sudah diambil oleh pelanggan."
        confirmLabel="Ya, Tutup"
        variant="default"
        loading={state.isClosing}
        onConfirm={handleCloseTicket}
      />
      <ConfirmDialog
        open={state.showCancelConfirm}
        onOpenChange={(v) =>
          dispatch({ type: 'showCancelConfirm', payload: v })
        }
        title="Batalkan Tiket?"
        description="Yakin ingin membatalkan tiket ini? Semua part yang diusulkan akan dibatalkan."
        confirmLabel="Ya, Batalkan"
        variant="destructive"
        loading={state.isCancelling}
        onConfirm={handleCancelQuote}
      />
    </main>
  );
};

const LoadingState = () => (
  <div className="min-h-screen planner-bg flex flex-col items-center justify-center gap-6 text-[var(--primary-foreground)]">
    <Loader2
      className="motion-safe:animate-spin"
      size={40}
      strokeWidth={1}
      aria-hidden="true"
    />
    <p className="text-[10px] font-black uppercase tracking-[0.6em]">
      Synchronizing…
    </p>
  </div>
);

export default ServiceRequestDetail;
