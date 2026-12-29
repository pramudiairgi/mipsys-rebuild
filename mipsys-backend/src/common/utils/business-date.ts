import { srConfig } from '../../config';

/**
 * Tanggal bisnis format YYYY-MM-DD pada timezone yang dikonfigurasi
 * (default Asia/Jakarta). Dipakai agar tanggal tidak mundur ke hari
 * sebelumnya saat server berjalan pada UTC dini hari.
 */
export function getBusinessDate(
  date: Date = new Date(),
  timeZone: string = srConfig.timeZone
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') values[part.type] = part.value;
  }
  return `${values.year}-${values.month}-${values.day}`;
}

/** Tanggal bisnis tanpa pemisah, format YYYYMMDD. */
export function getBusinessDateStamp(
  date: Date = new Date(),
  timeZone: string = srConfig.timeZone
): string {
  return getBusinessDate(date, timeZone).replace(/-/g, '');
}
