import { SQL, sql } from 'drizzle-orm';
import { serviceRequests } from '../database/schema';

export const SR_SLA_WARN_DAYS = 3;
export const SR_SLA_CRITICAL_DAYS = 7;

export const SR_ALL_STATUSES = [
  'WAITING_CHECK',
  'CHECK',
  'WAITING_APPROVE',
  'AWAITING_PARTS',
  'SERVICE',
  'DONE',
  'CANCEL',
  'CLOSED',
] as const;

export const SR_ACTIVE_STATUSES = [
  'WAITING_CHECK',
  'CHECK',
  'WAITING_APPROVE',
  'AWAITING_PARTS',
  'SERVICE',
  'DONE',
] as const;

export type SrStatus = (typeof SR_ALL_STATUSES)[number];
export type SrSlaLevel = 'warning' | 'critical';

export interface SrAgingDates {
  statusService?: string | null;
  incomingDate?: string | Date | null;
  checkDate?: string | Date | null;
  spDate?: string | Date | null;
  approveDate?: string | Date | null;
  readyDate?: string | Date | null;
  closeDate?: string | Date | null;
  updatedAt?: string | Date | null;
}

export interface SrAging {
  ageDays: number | null;
  statusAgeDays: number | null;
  slaLevel: SrSlaLevel | null;
}

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function toUtcDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : startOfUtcDay(value);
  }
  const text = String(value).trim();
  if (!text) return null;
  // Kolom date PostgreSQL dikembalikan sebagai 'YYYY-MM-DD'; ambil bagian
  // tanggalnya agar tidak bergeser karena timezone server.
  const datePart = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (datePart) {
    const year = Number(datePart[1]);
    const month = Number(datePart[2]);
    const day = Number(datePart[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : startOfUtcDay(parsed);
}

function diffCalendarDays(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / 86400000));
}

/**
 * Tanggal mulai status berjalan. Status terminal (CANCEL/CLOSED) tidak
 * dihitung sebagai antrean aktif sehingga mengembalikan null.
 */
export function resolveStatusStartDate(input: SrAgingDates): Date | null {
  const incoming = toUtcDate(input.incomingDate);
  const check = toUtcDate(input.checkDate);
  const sp = toUtcDate(input.spDate);
  const approve = toUtcDate(input.approveDate);
  const ready = toUtcDate(input.readyDate);
  const updated = toUtcDate(input.updatedAt);

  switch (input.statusService) {
    case 'WAITING_CHECK':
      return incoming;
    case 'CHECK':
      return check ?? incoming;
    case 'WAITING_APPROVE':
      return sp ?? check ?? incoming;
    case 'AWAITING_PARTS':
    case 'SERVICE':
      return approve ?? sp ?? check ?? incoming;
    case 'DONE':
      return ready ?? updated ?? approve ?? incoming;
    default:
      return null;
  }
}

export function computeSrAging(
  input: SrAgingDates,
  now: Date = new Date()
): SrAging {
  const today = startOfUtcDay(now);
  const incoming = toUtcDate(input.incomingDate);
  const ageDays = incoming ? diffCalendarDays(incoming, today) : null;
  const start = resolveStatusStartDate(input);
  const statusAgeDays = start ? diffCalendarDays(start, today) : null;

  let slaLevel: SrSlaLevel | null = null;
  if (statusAgeDays !== null) {
    if (statusAgeDays > SR_SLA_CRITICAL_DAYS) slaLevel = 'critical';
    else if (statusAgeDays > SR_SLA_WARN_DAYS) slaLevel = 'warning';
  }

  return { ageDays, statusAgeDays, slaLevel };
}

/** Ekspresi SQL tanggal mulai status aktif (harus sama dengan helper di atas). */
export function srStatusStartSql(): SQL {
  return sql`CASE ${serviceRequests.statusService}
    WHEN 'WAITING_CHECK' THEN ${serviceRequests.incomingDate}
    WHEN 'CHECK' THEN COALESCE(${serviceRequests.checkDate}, ${serviceRequests.incomingDate})
    WHEN 'WAITING_APPROVE' THEN COALESCE(${serviceRequests.spDate}, ${serviceRequests.checkDate}, ${serviceRequests.incomingDate})
    WHEN 'AWAITING_PARTS' THEN COALESCE(${serviceRequests.approveDate}, ${serviceRequests.spDate}, ${serviceRequests.checkDate}, ${serviceRequests.incomingDate})
    WHEN 'SERVICE' THEN COALESCE(${serviceRequests.approveDate}, ${serviceRequests.spDate}, ${serviceRequests.checkDate}, ${serviceRequests.incomingDate})
    WHEN 'DONE' THEN COALESCE(${serviceRequests.readyDate}, ${serviceRequests.updatedAt}::date, ${serviceRequests.approveDate}, ${serviceRequests.incomingDate})
    ELSE NULL
  END`;
}

/** Tiket aktif yang sudah lebih dari batas warning di status berjalan. */
export function srAttentionCondition(): SQL {
  return sql`${serviceRequests.statusService} IN ('WAITING_CHECK', 'CHECK', 'WAITING_APPROVE', 'AWAITING_PARTS', 'SERVICE', 'DONE') AND (CURRENT_DATE - ${srStatusStartSql()}) > ${SR_SLA_WARN_DAYS}`;
}
