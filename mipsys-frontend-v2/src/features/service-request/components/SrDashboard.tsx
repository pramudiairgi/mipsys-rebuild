'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  ExternalLink,
  ArrowLeft,
  ArrowRight,
  RefreshCcw,
  AlertTriangle,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { srApi } from '../api/sr-api';
import { SrFilterBar } from './SrFilterBar';
import { SrExportButton } from './SrExportButton';
import { SrStatusBadge } from './SrStatusBadge';
import { useAuth } from '@/src/lib/auth-context';
import { extractApiError } from '@/src/lib/api-error';
import { cn } from '@/src/lib/utils';
import type { Column } from '@/src/components/ui/data-table';
import type { ServiceType, SrListItem, SrStats } from '../types';
import {
  SR_ALL_STATUSES,
  SR_SLA_CRITICAL_DAYS,
  SR_SLA_WARN_DAYS,
  SR_STATUS_BADGE_CLASS,
  SR_STATUS_LABEL,
  formatAgeDays,
  formatServiceTypeLabel,
  formatSrDate,
  getSlaBadgeClass,
  getSlaText,
} from '../utils/sr-status';
import { EmptyState } from '@/src/components/ui/empty-state';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/src/components/ui/card';
import { DataTable } from '@/src/components/ui/data-table';
import { PageHeader } from '@/src/components/ui/page-header';
import { Progress } from '@/src/components/ui/progress';
import { Skeleton } from '@/src/components/ui/skeleton';

const LIMIT = 10;

const columns: Column<SrListItem>[] = [
  {
    header: 'No. SR',
    cell: (sr) => (
      <span className="font-bold text-[var(--foreground)] font-mono text-sm">
        {sr.ticketNumber}
      </span>
    ),
  },
  {
    header: 'Pelanggan',
    cell: (sr) => (
      <span className="font-medium text-[var(--foreground)]/80">
        {sr.customerName || '-'}
      </span>
    ),
  },
  {
    header: 'Model',
    cell: (sr) => (
      <span className="text-[var(--muted-foreground)]">
        {sr.modelName || '-'}
      </span>
    ),
  },
  {
    header: 'Serial',
    cell: (sr) => (
      <Badge
        variant="outline"
        className="font-mono text-[9px] font-black bg-[var(--primary)]/10 text-[var(--primary)] border-none"
      >
        {sr.serialNumber || '-'}
      </Badge>
    ),
  },
  {
    header: 'Status',
    headerClassName: 'text-center',
    cell: (sr) => (
      <div className="flex justify-center">
        <SrStatusBadge status={sr.statusService} />
      </div>
    ),
  },
  {
    header: 'Umur / SLA',
    cell: (sr) => {
      const slaLabel = getSlaText(sr.slaLevel);
      return (
        <div className="flex flex-col items-start gap-1">
          <span className="text-xs font-mono text-[var(--muted-foreground)]">
            {formatAgeDays(sr.ageDays)}
          </span>
          {sr.statusAgeDays !== null && sr.statusAgeDays !== undefined && (
            <Badge
              variant="outline"
              className={cn(
                'px-1.5 py-0 text-[10px] font-bold tabular-nums whitespace-nowrap',
                getSlaBadgeClass(sr.slaLevel),
              )}
            >
              {slaLabel ? `${slaLabel}` : ''}
            </Badge>
          )}
        </div>
      );
    },
  },
  {
    header: 'Tanggal',
    cell: (sr) => (
      <span className="text-xs text-[var(--muted-foreground)] font-mono">
        {formatSrDate(sr.incomingDate)}
      </span>
    ),
  },
  {
    header: 'Aksi',
    headerClassName: 'text-right',
    cell: (sr) => (
      <div className="flex justify-end">
        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link href={`/service-request/${sr.ticketNumber}`}>
            Detail <ExternalLink size={12} aria-hidden="true" />
          </Link>
        </Button>
      </div>
    ),
  },
];

export function SrDashboard() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const [data, setData] = useState<SrListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<SrStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [serviceType, setServiceType] = useState<'ALL' | ServiceType>('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [page, setPage] = useState(1);
  const listRequestId = useRef(0);

  const fetchList = useCallback(async () => {
    const requestId = ++listRequestId.current;
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const result = await srApi.getAll({
        search: searchTerm.trim() || undefined,
        page,
        limit: LIMIT,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        serviceType: serviceType === 'ALL' ? undefined : serviceType,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        attention: attentionOnly || undefined,
      });
      if (requestId !== listRequestId.current) return;
      if (Array.isArray(result)) {
        setData(result);
        setTotal(result.length);
      } else {
        setData(result.data ?? []);
        setTotal(Number(result.total) || 0);
      }
    } catch (error) {
      if (requestId !== listRequestId.current) return;
      const message = extractApiError(
        error,
        'Gagal memuat daftar Service Request',
      );
      setErrorMsg(message);
      setData([]);
      setTotal(0);
      toast.error(message);
    } finally {
      if (requestId === listRequestId.current) setIsLoading(false);
    }
  }, [
    searchTerm,
    page,
    statusFilter,
    serviceType,
    startDate,
    endDate,
    attentionOnly,
  ]);

  const fetchStats = useCallback(async () => {
    try {
      setIsStatsLoading(true);
      const result = await srApi.getDashboardStats();
      setStats(result);
    } catch (error) {
      console.error('Gagal memuat ringkasan Service Request:', error);
    } finally {
      setIsStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchList();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchList]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchStats();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchStats]);

  // Pencarian langsung berjalan saat pengguna berhenti mengetik.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm((prev) => {
        const next = searchInput.trim();
        return prev === next ? prev : next;
      });
      setPage((prev) => (prev === 1 ? prev : 1));
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchTerm(searchInput.trim());
    setPage(1);
  };

  const handleStatusChipClick = (status: string) => {
    setStatusFilter((prev) => (prev === status ? 'ALL' : status));
    setPage(1);
  };

  const handleServiceTypeChange = (value: 'ALL' | ServiceType) => {
    setServiceType(value);
    setPage(1);
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    setPage(1);
  };

  const handleEndDateChange = (value: string) => {
    setEndDate(value);
    setPage(1);
  };

  const handleAttentionToggle = () => {
    setAttentionOnly((prev) => !prev);
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    searchTerm ||
    statusFilter !== 'ALL' ||
    serviceType !== 'ALL' ||
    startDate ||
    endDate ||
    attentionOnly,
  );

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchTerm('');
    setStatusFilter('ALL');
    setServiceType('ALL');
    setStartDate('');
    setEndDate('');
    setAttentionOnly(false);
    setPage(1);
  };

  const handleRefresh = () => {
    void fetchList();
    void fetchStats();
  };

  const statsTotal = stats?.total ?? 0;
  const pctOfTotal = (count: number) =>
    statsTotal > 0 ? Math.round((count / statsTotal) * 100) : 0;
  const slaWarnDays = stats?.sla?.warnDays ?? SR_SLA_WARN_DAYS;
  const slaCriticalDays = stats?.sla?.criticalDays ?? SR_SLA_CRITICAL_DAYS;
  const completionCount = (stats?.ready ?? 0) + (stats?.closed ?? 0);
  const completionPct = pctOfTotal(completionCount);

  const kpis = stats
    ? [
      {
        label: 'Total Tiket',
        value: stats.total,
        detail: `${stats.attention} perlu perhatian`,
      },
      {
        label: 'Antrean',
        value: stats.pending,
        detail: `${pctOfTotal(stats.pending)}% dari total`,
      },
      {
        label: 'Dikerjakan',
        value: stats.inService,
        detail: `${pctOfTotal(stats.inService)}% dari total`,
      },
      {
        label: 'Menunggu Part',
        value: stats.awaitingParts,
        detail: `${pctOfTotal(stats.awaitingParts)}% dari total`,
      },
      {
        label: 'Siap Ambil',
        value: stats.ready,
        detail: `${pctOfTotal(stats.ready)}% dari total`,
      },
      {
        label: 'Selesai',
        value: stats.closed,
        detail: `${pctOfTotal(stats.closed)}% dari total`,
      },
      {
        label: 'Dibatalkan',
        value: stats.cancelled,
        detail: `${pctOfTotal(stats.cancelled)}% dari total`,
      },
    ]
    : [];

  const totalPages = Math.max(1, Math.ceil(total / LIMIT));
  const fromItem =
    total === 0 ? 0 : Math.min((page - 1) * LIMIT + 1, total);
  const toItem = Math.min(page * LIMIT, total);

  return (
    <div className="space-y-8 animate-fade-in">
      <PageHeader
        title="Service Request"
        subtitle="Daftar seluruh tiket permintaan servis di sistem MiPSys."
      >
        <Button
          variant="outline"
          onClick={handleRefresh}
          disabled={isLoading}
          className="h-10 rounded-xl gap-2 text-xs font-black tracking-widest border-[var(--border)]"
          aria-label="Muat ulang data"
        >
          <RefreshCcw
            size={16}
            className={isLoading ? 'motion-safe:animate-spin' : ''}
            aria-hidden="true"
          />
          REFRESH
        </Button>
        <SrExportButton
          params={{
            search: searchTerm || undefined,
            status: statusFilter === 'ALL' ? undefined : statusFilter,
            serviceType: serviceType === 'ALL' ? undefined : serviceType,
            startDate: startDate || undefined,
            endDate: endDate || undefined,
            attention: attentionOnly || undefined,
          }}
        />
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Ringkasan Service Request</CardTitle>
          <CardDescription>Kondisi tiket servis saat ini</CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {isStatsLoading && !stats ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {Array.from({ length: 8 }).map((_, idx) => (
                <Skeleton key={idx} className="h-[92px] rounded-xl" />
              ))}
            </div>
          ) : stats ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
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

                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={attentionOnly}
                  onClick={handleAttentionToggle}
                  className={cn(
                    'h-auto w-full flex-col items-start justify-start gap-1 whitespace-normal rounded-xl border-transparent bg-muted/40 p-3 text-left font-normal hover:bg-muted/60',
                    attentionOnly && 'ring-2 ring-[var(--primary)]',
                    stats.attention > 0 && 'bg-amber-500/10',
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Perlu Perhatian
                    <AlertTriangle
                      className={cn(
                        'size-3.5',
                        stats.attention > 0
                          ? 'text-amber-400'
                          : 'text-muted-foreground',
                      )}
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    className={cn(
                      'font-heading text-2xl font-semibold tabular-nums',
                      stats.attention > 0 && 'text-amber-400',
                    )}
                  >
                    {stats.attention.toLocaleString('id-ID')}
                  </span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {stats.critical} kritis (&gt;{slaCriticalDays} hari)
                  </span>
                </Button>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
                  <span className="font-medium text-[var(--foreground)]">
                    Progres penyelesaian (Ready + Closed)
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {completionCount.toLocaleString('id-ID')}/
                    {statsTotal.toLocaleString('id-ID')} tiket (
                    {completionPct}%)
                  </span>
                </div>
                <Progress
                  value={completionPct}
                  aria-label="Progres penyelesaian Service Request"
                  className="h-1.5 rounded-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="micro-label text-muted-foreground">
                    Rincian Status
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    Klik status untuk memfilter, klik lagi untuk semua
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SR_ALL_STATUSES.map((status) => {
                    const count = stats.byStatus[status] ?? 0;
                    const isActive = statusFilter === status;
                    return (
                      <Button
                        key={status}
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={count === 0 && !isActive}
                        aria-pressed={isActive}
                        title={
                          isActive
                            ? 'Klik lagi untuk menampilkan semua status'
                            : `Filter status ${SR_STATUS_LABEL[status]}`
                        }
                        onClick={() => handleStatusChipClick(status)}
                        className={cn(
                          'rounded-full border px-2.5 text-[11px] font-bold transition-all',
                          SR_STATUS_BADGE_CLASS[status],
                          isActive &&
                          'ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--card)]',
                          count === 0 && !isActive && 'opacity-35',
                        )}
                      >
                        {SR_STATUS_LABEL[status]}
                        <Badge
                          variant="secondary"
                          className="ml-1 h-4 px-1.5 text-[10px] tabular-nums"
                        >
                          {count}
                        </Badge>
                      </Button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">
              Ringkasan tidak tersedia. Klik Refresh untuk memuat ulang.
            </p>
          )}
        </CardContent>

        <CardFooter className="text-[11px] text-muted-foreground">
          Ambang Perlu Perhatian: &gt;{slaWarnDays} hari di status berjalan
          (kritis &gt;{slaCriticalDays} hari).
        </CardFooter>
      </Card>

      <SrFilterBar
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        onSearch={handleSearch}
        serviceType={serviceType}
        onServiceTypeChange={handleServiceTypeChange}
        startDate={startDate}
        endDate={endDate}
        onStartDateChange={handleStartDateChange}
        onEndDateChange={handleEndDateChange}
        attentionOnly={attentionOnly}
        onAttentionToggle={handleAttentionToggle}
        attentionCount={stats?.attention}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
      />

      <DataTable
        columns={columns}
        data={data}
        keyExtractor={(sr) => sr.id}
        isLoading={isLoading}
        isEmpty={!isLoading && data.length === 0}
        loadingContent={
          <div className="flex justify-center py-32">
            <div className="flex flex-col items-center gap-4">
              <Loader2
                className="h-10 w-10 motion-safe:animate-spin text-[var(--primary)]/40"
                aria-hidden="true"
              />
              <p className="micro-label text-[var(--muted-foreground)] animate-pulse">
                Memuat data…
              </p>
            </div>
          </div>
        }
        emptyContent={
          <div className="py-24">
            {errorMsg ? (
              <EmptyState
                icon={
                  <AlertTriangle
                    size={32}
                    className="mx-auto mb-4 text-[var(--destructive)]"
                  />
                }
                title="Gagal memuat data"
                description={errorMsg}
                actionLabel="Coba Lagi"
                onAction={() => void fetchList()}
              />
            ) : hasActiveFilters ? (
              <EmptyState
                icon={
                  <Search
                    size={32}
                    className="mx-auto mb-4 text-[var(--muted-foreground)]"
                  />
                }
                title="Tidak ada tiket yang cocok"
                description="Coba ubah kata kunci atau reset filter yang aktif."
                actionLabel="Reset Filter"
                onAction={handleResetFilters}
              />
            ) : (
              <EmptyState
                title="Belum ada tiket servis"
                description="Tambahkan permintaan service pertama Anda untuk memulai."
                actionLabel={isAdmin ? 'Buat Permintaan Baru' : undefined}
                onAction={
                  isAdmin
                    ? () => router.push('/service-request/new')
                    : undefined
                }
              />
            )}
          </div>
        }
        footer={
          <div className="flex w-full flex-col items-start justify-between gap-3 px-2 sm:flex-row sm:items-center">
            <p className="micro-label text-[var(--muted-foreground)]">
              Menampilkan{' '}
              <span className="text-[var(--foreground)]">
                {fromItem}–{toItem}
              </span>{' '}
              dari{' '}
              <span className="text-[var(--foreground)]">
                {total.toLocaleString('id-ID')}
              </span>{' '}
              tiket
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || isLoading}
                className="gap-2"
              >
                <ArrowLeft size={14} aria-hidden="true" /> Kembali
              </Button>
              <Badge
                variant="outline"
                className="h-7 min-w-7 justify-center  px-2 font-black tabular-nums"
              >
                {page} / {totalPages}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || isLoading}
                className="gap-2"
              >
                Lanjut <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>
        }
      />
    </div>
  );
}
