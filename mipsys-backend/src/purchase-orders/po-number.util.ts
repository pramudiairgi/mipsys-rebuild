import { sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { financeSettings } from '../database/schema';
import { poConfig } from '../config';

export const PO_NUMBER_PREFIX = 'PO';
export const AUTO_PO_NUMBER_PREFIX = 'PO-AUTO';
export const PO_COUNTER_PAD_LENGTH = 4;

type PoNumberDb = Pick<NodePgDatabase<typeof schema>, 'insert'>;

export function getPoDateStamp(
  date: Date = new Date(),
  timeZone: string = poConfig.timeZone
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
  return `${values.year}${values.month}${values.day}`;
}

export function formatPoNumber(
  prefix: string,
  dateStamp: string,
  counter: number
): string {
  return `${prefix}-${dateStamp}-${String(counter).padStart(
    PO_COUNTER_PAD_LENGTH,
    '0'
  )}`;
}

export async function nextPoNumber(
  db: PoNumberDb,
  prefix: string,
  date: Date = new Date()
): Promise<string> {
  const dateStamp = getPoDateStamp(date);
  const counterKey = `po_counter_${dateStamp}`;

  const [row] = await db
    .insert(financeSettings)
    .values({
      key: counterKey,
      value: '1',
      description: `PO counter for ${dateStamp}`,
    })
    .onConflictDoUpdate({
      target: financeSettings.key,
      set: {
        value: sql`CAST(CAST(${financeSettings.value} AS INTEGER) + 1 AS TEXT)`,
      },
    })
    .returning({ value: financeSettings.value });

  const counter = row ? parseInt(row.value, 10) : 1;
  return formatPoNumber(prefix, dateStamp, counter);
}
