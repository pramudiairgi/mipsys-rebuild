import type { ServiceStatus, SrSlaLevel } from '../types';

export const SR_ALL_STATUSES: ServiceStatus[] = [
  'WAITING_CHECK',
  'CHECK',
  'WAITING_APPROVE',
  'AWAITING_PARTS',
  'SERVICE',
  'DONE',
  'CANCEL',
  'CLOSED',
];

export const SR_ACTIVE_STATUSES: ServiceStatus[] = [
  'WAITING_CHECK',
  'CHECK',
  'WAITING_APPROVE',
  'AWAITING_PARTS',
  'SERVICE',
  'DONE',
];

export const SR_STATUS_LABEL: Record<ServiceStatus, string> = {
  WAITING_CHECK: 'Pending',
  CHECK: 'Check',
  WAITING_APPROVE: 'Menunggu Approve',
  AWAITING_PARTS: 'Menunggu Part',
  SERVICE: 'In Service',
  DONE: 'Ready',
  CANCEL: 'Cancelled',
  CLOSED: 'Closed',
};

export const SR_STATUS_BADGE_CLASS: Record<ServiceStatus, string> = {
  WAITING_CHECK:
    'bg-[var(--accent)]/10 text-[var(--accent)] border-[var(--accent)]/30',
  CHECK: 'bg-violet-500/10 text-violet-400 border-violet-500/30',
  WAITING_APPROVE:
    'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/30',
  AWAITING_PARTS: 'bg-orange-500/10 text-orange-400 border-orange-500/30',
  SERVICE: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
  DONE: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  CANCEL:
    'bg-[var(--destructive)]/10 text-[var(--destructive)] border-[var(--destructive)]/30',
  CLOSED: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
};

export const SR_SLA_WARN_DAYS = 3;
export const SR_SLA_CRITICAL_DAYS = 7;

const SR_STATUS_ALIAS: Record<string, ServiceStatus> = {
  CANCELLED: 'CANCEL',
};

export function normalizeSrStatus(status: string): ServiceStatus | null {
  const normalized = SR_STATUS_ALIAS[status] ?? status;
  return (SR_ALL_STATUSES as string[]).includes(normalized)
    ? (normalized as ServiceStatus)
    : null;
}

export function getSrStatusLabel(status: string): string {
  const normalized = normalizeSrStatus(status);
  return normalized ? SR_STATUS_LABEL[normalized] : status;
}

export function getSrStatusBadgeClass(status: string): string {
  const normalized = normalizeSrStatus(status);
  return normalized ? SR_STATUS_BADGE_CLASS[normalized] : '';
}

export function isActiveSrStatus(status: string): boolean {
  const normalized = normalizeSrStatus(status);
  return normalized ? SR_ACTIVE_STATUSES.includes(normalized) : false;
}

export function formatAgeDays(days: number | null | undefined): string {
  if (days === null || days === undefined) return '-';
  if (days <= 0) return 'Hari ini';
  return `${days} hari`;
}

export function formatSrDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatSrDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getSlaBadgeClass(level: SrSlaLevel): string {
  switch (level) {
    case 'critical':
      return 'border-red-500/40 bg-red-500/10 text-red-400';
    case 'warning':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-400';
    default:
      return 'border-border/40 bg-[var(--muted)]/40 text-[var(--muted-foreground)]';
  }
}

export function getSlaText(level: SrSlaLevel): string | null {
  if (level === 'critical') return 'Kritis';
  if (level === 'warning') return 'Perlu Perhatian';
  return null;
}

export function formatServiceTypeLabel(serviceType: string): string {
  if (serviceType === 'WARRANTY') return 'Warranty';
  if (serviceType === 'NON_WARRANTY') return 'Non Warranty';
  return serviceType || '-';
}
