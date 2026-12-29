import { sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { financeSettings } from '../database/schema';
import { getBusinessDateStamp } from '../common/utils/business-date';

export const SR_NUMBER_PREFIX = 'SR';
export const SR_COUNTER_PAD_LENGTH = 4;

type SrNumberDb = Pick<NodePgDatabase<typeof schema>, 'insert'>;

export function formatSrTicketNumber(
  dateStamp: string,
  counter: number
): string {
  return `${SR_NUMBER_PREFIX}-${dateStamp}-${String(counter).padStart(
    SR_COUNTER_PAD_LENGTH,
    '0'
  )}`;
}

export async function nextSrTicketNumber(
  db: SrNumberDb,
  date: Date = new Date()
): Promise<string> {
  const dateStamp = getBusinessDateStamp(date);
  const counterKey = `sr_counter_${dateStamp}`;

  const [row] = await db
    .insert(financeSettings)
    .values({
      key: counterKey,
      value: '1',
      description: `SR counter for ${dateStamp}`,
    })
    .onConflictDoUpdate({
      target: financeSettings.key,
      set: {
        value: sql`CAST(CAST(${financeSettings.value} AS INTEGER) + 1 AS TEXT)`,
      },
    })
    .returning({ value: financeSettings.value });

  const counter = row ? parseInt(row.value, 10) : 1;
  return formatSrTicketNumber(dateStamp, counter);
}
