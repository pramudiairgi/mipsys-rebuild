import {
  pgTable,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const suppliers = pgTable(
  'suppliers',
  {
    id: integer('id').generatedAlwaysAsIdentity().primaryKey(),
    name: varchar('name', { length: 150 }).notNull().unique(),
    phone: varchar('phone', { length: 50 }),
    address: text('address'),
    isActive: boolean('is_active').default(true).notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' })
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => ({
    nameIdx: index('supplier_name_idx').on(table.name),
    activeIdx: index('supplier_active_idx').on(table.isActive),
    defaultIdx: index('supplier_default_idx').on(table.isDefault),
  })
);
